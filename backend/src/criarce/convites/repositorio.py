"""Convites por e-mail: uso único, 7 dias e limite de envios por endereço e por equipe.

O banco guarda só o hash do token.
"""

import math
import secrets
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID

import asyncpg
from pydantic import BaseModel, Field

from criarce.banco import Conexao, Pool, conexao
from criarce.erros import Conflito, ConviteNaoEncontrado, LimiteDeEnvios
from criarce.login.cripto import hash_token

type TipoConvite = Literal["mentor", "equipe"]
type SituacaoConvite = Literal["pendente", "nao-enviado", "aceito", "vencido", "cancelado"]

_MAX_ENVIOS_POR_HORA = 5
_MAX_PENDENTES_POR_EQUIPE = 10
_MAX_ENVIOS_POR_HORA_E_EQUIPE = 20
_MINUTO = timedelta(minutes=1)
_HORA = timedelta(hours=1)
_VALIDADE = timedelta(days=7)

# `clock_timestamp`, aqui e abaixo: `now()` é o início da transação, anterior à espera pelas travas.
# `cancelado_em` igual a `expira_em` é a marca da limpeza em um convite vencido, que continua vencido.
_CONVITE = """
    id, email, criado_em as "criadoEm", expira_em as "validoAte",
    coalesce(aceito_em, nullif(cancelado_em, expira_em)) as "encerradoEm",
    case when aceito_em is not null then 'aceito' when cancelado_em <> expira_em then 'cancelado'
      when expira_em <= clock_timestamp() then 'vencido' when enviado_em is null then 'nao-enviado'
      else 'pendente' end as situacao
"""


class Convite(BaseModel):
    id: UUID
    # Nulo depois da limpeza.
    email: str | None
    situacao: SituacaoConvite
    criadoEm: datetime
    validoAte: datetime
    # Do aceite ou do cancelamento.
    encerradoEm: datetime | None
    # Para a rota escolher entre 201 e 200; fica fora da resposta.
    novo: bool = Field(default=False, exclude=True)


def _convite(linha: asyncpg.Record | None, novo: bool = False) -> Convite:
    assert linha
    return Convite.model_validate({**linha, "novo": novo})


# Vale entre as réplicas, e vem sempre antes da trava da linha.
async def _travar_email(con: Conexao, email: str) -> None:
    await con.execute("select pg_advisory_xact_lock(hashtext($1))", f"convites:{email}")


async def travar_de_mentor(con: Conexao, email: str) -> list[UUID]:
    """O convite de mentor em aberto deste endereço, se houver. Até o fim da transação, ele não muda nem nasce outro."""
    await _travar_email(con, email)
    linhas = await con.fetch(
        "select id from convites where email = $1 and equipe_id is null and aceito_em is null and cancelado_em is null"
        " for update",
        email,
    )
    return [linha["id"] for linha in linhas]


# Sem `equipe_id`, só os convites de mentor.
async def _travar_convite(con: Conexao, convite_id: UUID, equipe_id: UUID | None) -> asyncpg.Record:
    linha = await con.fetchrow(
        "select aceito_em, cancelado_em, expira_em <= clock_timestamp() as vencido from convites"
        " where id = $1 and equipe_id is not distinct from $2 for update",
        convite_id,
        equipe_id,
    )
    if not linha:
        raise ConviteNaoEncontrado
    if linha["aceito_em"]:
        raise Conflito("convite_aceito", "Este convite já foi aceito.")
    return linha


# 90 dias depois do fim, o e-mail sai e a linha fica. `skip locked`: a limpeza não espera quem usa um convite.
# Uma por vez: duas poderiam segurar, cada uma, o convite que a outra vai renovar.
async def _limpar(con: Conexao) -> None:
    if not await con.fetchval("select pg_try_advisory_xact_lock(hashtext('convites:limpeza'))"):
        return
    await con.execute(
        """
        update convites set email = null, cancelado_em = coalesce(cancelado_em, expira_em)
        where id in (
          select id from convites
          where email is not null and aceito_em is null
            and coalesce(cancelado_em, expira_em) < clock_timestamp() - interval '90 days'
          for update skip locked
        )
        """
    )


# Com a linha da equipe travada, para que dois pedidos juntos não passem do limite. Chame antes de criar um convite ou
# de renovar um vencido: o que ainda vale já está na conta.
async def _conferir_pendentes(con: Conexao, equipe_id: UUID | None) -> None:
    if equipe_id and _MAX_PENDENTES_POR_EQUIPE <= await con.fetchval(
        "select count(*) from convites where equipe_id = $1 and aceito_em is null and cancelado_em is null"
        " and expira_em > clock_timestamp()",
        equipe_id,
    ):
        raise Conflito(
            "limite_de_convites",
            "A equipe já tem dez convites pendentes. Cancele um deles para convidar outra pessoa.",
        )


# Com a linha da equipe travada. Os convites que a representante fez em outra equipe também contam: desfazer e criar de
# novo não zera o limite. Todo envio grava `expira_em`, e por isso ele diz a hora do último, mesmo de um convite
# encerrado ou de um envio que falhou. A soma é aproximada, porque a linha não guarda a hora de cada envio: os
# anteriores contam enquanto o último for recente, e deixam de contar se o convite é reenviado em outra janela do
# endereço.
async def _conferir_envios_da_equipe(con: Conexao, equipe_id: UUID, agora: datetime) -> None:
    # O envio que precisa sair da última hora para haver lugar.
    limite: datetime | None = await con.fetchval(
        """
        select max(expira_em) from (
          select expira_em, sum(envios) over (order by expira_em desc) as total
          from convites where expira_em > $2 and (equipe_id = $1 or criado_por = (
            select usuario_id from equipe_pessoas
            where equipe_id = $1 and saida_em is null and papel = 'representante'
          ))
        ) recentes where total >= $3
        """,
        equipe_id,
        agora + _VALIDADE - _HORA,
        _MAX_ENVIOS_POR_HORA_E_EQUIPE,
    )
    if limite:
        raise LimiteDeEnvios(
            "A equipe enviou muitos convites na última hora. Aguarde para enviar outro.",
            math.ceil((limite - _VALIDADE + _HORA - agora).total_seconds()),
        )


# Com o e-mail travado. Devolve a hora do envio e o início da janela, que é a mesma em todas as linhas do endereço.
async def _reservar_envio(con: Conexao, email: str, equipe_id: UUID | None) -> tuple[datetime, datetime]:
    agora: datetime = await con.fetchval("select clock_timestamp()")
    if equipe_id:
        await _conferir_envios_da_equipe(con, equipe_id, agora)
    linhas = await con.fetch("select enviado_em, envios, janela_em from convites where email = $1", email)
    na_janela = [linha for linha in linhas if linha["janela_em"] > agora - _HORA]
    janela: datetime = max((linha["janela_em"] for linha in na_janela), default=agora)
    livre_em: datetime = max((linha["enviado_em"] + _MINUTO for linha in linhas if linha["enviado_em"]), default=agora)
    if sum(linha["envios"] for linha in na_janela) >= _MAX_ENVIOS_POR_HORA:
        livre_em = max(livre_em, janela + _HORA)
    if livre_em > agora:
        raise LimiteDeEnvios(
            "Este endereço recebeu um convite há pouco. Aguarde para enviar outro.",
            math.ceil((livre_em - agora).total_seconds()),
        )
    return agora, janela


async def _emitir(con: Conexao, convite_id: UUID, email: str, equipe_id: UUID | None) -> tuple[Convite, str]:
    agora, janela = await _reservar_envio(con, email, equipe_id)
    token = secrets.token_urlsafe(32)
    linha = await con.fetchrow(
        f"""
        update convites set token_hash = $2, expira_em = $3, enviado_em = $4,
          envios = case when janela_em = $5 then envios + 1 else 1 end, janela_em = $5
        where id = $1 returning {_CONVITE}
        """,
        convite_id,
        hash_token(token),
        agora + _VALIDADE,
        agora,
        janela,
    )
    return _convite(linha), token


async def listar(con: Conexao, equipe_id: UUID | None) -> list[Convite]:
    """Os da equipe. Com `None`, só os de mentor."""
    linhas = await con.fetch(
        f"select {_CONVITE} from convites where equipe_id is not distinct from $1 order by criado_em desc", equipe_id
    )
    return [_convite(linha) for linha in linhas]


# `convidar`, `renovar` e `cancelar` rodam na transação de quem chama. O token volta para ser enviado depois do
# commit; `enviado_em` já fica gravado, para que um segundo clique não invalide o link que está a caminho.
# Com `equipe_id`, quem chama já travou a linha da equipe e conferiu a representante. Sem ele, só há convites de mentor.


async def convidar(
    con: Conexao, tipo: TipoConvite, email: str, autor: UUID, equipe_id: UUID | None = None
) -> tuple[Convite, str | None]:
    """Sem token, é a repetição do mesmo convite dentro de um minuto: nada a enviar."""
    await _travar_email(con, email)
    await _limpar(con)
    aberto = await con.fetchrow(
        f"select {_CONVITE}, enviado_em > clock_timestamp() - interval '1 minute' as recente from convites"
        " where email = $1 and equipe_id is not distinct from $2 and aceito_em is null and cancelado_em is null"
        " for update",
        email,
        equipe_id,
    )
    if aberto and aberto["recente"]:
        return _convite(aberto), None
    if not aberto or aberto["situacao"] == "vencido":
        await _conferir_pendentes(con, equipe_id)
    if aberto:
        return await _emitir(con, aberto["id"], email, equipe_id)

    agora, janela = await _reservar_envio(con, email, equipe_id)
    token = secrets.token_urlsafe(32)
    linha = await con.fetchrow(
        "insert into convites"
        " (email, tipo, token_hash, criado_por, criado_em, expira_em, enviado_em, janela_em, equipe_id)"
        f" values ($1, $2, $3, $4, $5, $6, $5, $7, $8) returning {_CONVITE}",
        email,
        tipo,
        hash_token(token),
        autor,
        agora,
        agora + _VALIDADE,
        janela,
        equipe_id,
    )
    return _convite(linha, novo=True), token


async def renovar(con: Conexao, convite_id: UUID, equipe_id: UUID | None = None) -> tuple[Convite, str]:
    email: str | None = await con.fetchval(
        "select email from convites where id = $1 and equipe_id is not distinct from $2", convite_id, equipe_id
    )
    if email:
        await _travar_email(con, email)
    linha = await _travar_convite(con, convite_id, equipe_id)
    # Sem e-mail, a limpeza já passou, e ela sempre preenche `cancelado_em`.
    if linha["cancelado_em"] or not email:
        raise Conflito("convite_cancelado", "Este convite foi cancelado. Crie um novo.")
    if linha["vencido"]:
        await _conferir_pendentes(con, equipe_id)
    return await _emitir(con, convite_id, email, equipe_id)


async def cancelar(con: Conexao, convite_id: UUID, equipe_id: UUID | None = None) -> tuple[Convite, bool]:
    """O convite, e se foi este pedido que o cancelou: a repetição não muda nada."""
    linha = await _travar_convite(con, convite_id, equipe_id)
    cancelado = await con.fetchrow(
        "update convites set cancelado_em = coalesce(cancelado_em, clock_timestamp())"
        f" where id = $1 returning {_CONVITE}",
        convite_id,
    )
    return _convite(cancelado), linha["cancelado_em"] is None


# Se o envio falhou, `enviado_em` volta a nulo e o reenvio é imediato, mas o envio continua a contar na hora.
async def marcar_envio(pool: Pool, convite_id: UUID, enviado: bool) -> Convite:
    async with conexao(pool) as con:
        linha = await con.fetchrow(
            f"update convites set enviado_em = case when $2 then enviado_em end where id = $1 returning {_CONVITE}",
            convite_id,
            enviado,
        )
    return _convite(linha)
