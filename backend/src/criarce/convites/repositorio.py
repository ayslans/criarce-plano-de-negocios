"""Convites por e-mail: uso único, 7 dias e limite de envios por endereço. O banco guarda só o hash do token."""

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
_MINUTO = timedelta(minutes=1)
_HORA = timedelta(hours=1)
_VALIDADE = timedelta(days=7)

# `clock_timestamp`, aqui e abaixo: `now()` é o início da transação, anterior à espera pelas travas.
_CONVITE = """
    id, email, criado_em as "criadoEm", expira_em as "validoAte",
    coalesce(aceito_em, cancelado_em) as "encerradoEm",
    case when aceito_em is not null then 'aceito' when cancelado_em is not null then 'cancelado'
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


# Sem `equipe_id`, só os convites de mentor.
async def _travar_convite(con: Conexao, convite_id: UUID, equipe_id: UUID | None) -> asyncpg.Record:
    linha = await con.fetchrow(
        "select aceito_em, cancelado_em from convites where id = $1 and tipo = $2 for update",
        convite_id,
        "equipe" if equipe_id else "mentor",
    )
    if not linha:
        raise ConviteNaoEncontrado
    if linha["aceito_em"]:
        raise Conflito("convite_aceito", "Este convite já foi aceito.")
    return linha


# 90 dias depois do fim, o e-mail sai e a linha fica. `skip locked`: a limpeza não espera nem causa deadlock.
async def _limpar(con: Conexao) -> None:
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


# Com o e-mail travado. Devolve a hora do envio e o início da janela, que é a mesma em todas as linhas do endereço.
async def _reservar_envio(con: Conexao, email: str) -> tuple[datetime, datetime]:
    agora: datetime = await con.fetchval("select clock_timestamp()")
    linhas = await con.fetch("select enviado_em, envios, janela_em from convites where email = $1", email)
    na_janela = [linha for linha in linhas if linha["janela_em"] > agora - _HORA]
    janela: datetime = max((linha["janela_em"] for linha in na_janela), default=agora)
    livre_em: datetime = max((linha["enviado_em"] + _MINUTO for linha in linhas if linha["enviado_em"]), default=agora)
    if sum(linha["envios"] for linha in na_janela) >= _MAX_ENVIOS_POR_HORA:
        livre_em = max(livre_em, janela + _HORA)
    if livre_em > agora:
        raise LimiteDeEnvios(math.ceil((livre_em - agora).total_seconds()))
    return agora, janela


async def _emitir(con: Conexao, convite_id: UUID, email: str) -> tuple[Convite, str]:
    agora, janela = await _reservar_envio(con, email)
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


async def listar(con: Conexao, tipo: TipoConvite) -> list[Convite]:
    linhas = await con.fetch(f"select {_CONVITE} from convites where tipo = $1 order by criado_em desc", tipo)
    return [_convite(linha) for linha in linhas]


# `convidar`, `renovar` e `cancelar` rodam na transação de quem chama. O token volta para ser enviado depois do
# commit; `enviado_em` já fica gravado, para que um segundo clique não invalide o link que está a caminho.


async def convidar(
    con: Conexao, tipo: TipoConvite, email: str, autor: UUID, equipe_id: UUID | None = None
) -> tuple[Convite, str | None]:
    """Sem token, é a repetição do mesmo convite dentro de um minuto: nada a enviar."""
    await _travar_email(con, email)
    await _limpar(con)
    aberto = await con.fetchrow(
        f"select {_CONVITE}, enviado_em > clock_timestamp() - interval '1 minute' as recente from convites"
        " where email = $1 and tipo = $2 and aceito_em is null and cancelado_em is null for update",
        email,
        tipo,
    )
    if aberto:
        return (_convite(aberto), None) if aberto["recente"] else await _emitir(con, aberto["id"], email)

    agora, janela = await _reservar_envio(con, email)
    token = secrets.token_urlsafe(32)
    linha = await con.fetchrow(
        "insert into convites (email, tipo, token_hash, criado_por, criado_em, expira_em, enviado_em, janela_em)"
        f" values ($1, $2, $3, $4, $5, $6, $5, $7) returning {_CONVITE}",
        email,
        tipo,
        hash_token(token),
        autor,
        agora,
        agora + _VALIDADE,
        janela,
    )
    return _convite(linha, novo=True), token


async def renovar(con: Conexao, convite_id: UUID, equipe_id: UUID | None = None) -> tuple[Convite, str]:
    email: str | None = await con.fetchval("select email from convites where id = $1", convite_id)
    if email:
        await _travar_email(con, email)
    linha = await _travar_convite(con, convite_id, equipe_id)
    # Sem e-mail, a limpeza já passou, e ela sempre preenche `cancelado_em`.
    if linha["cancelado_em"] or not email:
        raise Conflito("convite_cancelado", "Este convite foi cancelado. Crie um novo.")
    return await _emitir(con, convite_id, email)


async def cancelar(con: Conexao, convite_id: UUID, equipe_id: UUID | None = None) -> Convite:
    await _travar_convite(con, convite_id, equipe_id)
    return _convite(
        await con.fetchrow(
            "update convites set cancelado_em = coalesce(cancelado_em, clock_timestamp())"
            f" where id = $1 returning {_CONVITE}",
            convite_id,
        )
    )


# Se o envio falhou, `enviado_em` volta a nulo e o reenvio é imediato, mas o envio continua a contar na hora.
async def marcar_envio(pool: Pool, convite_id: UUID, enviado: bool) -> Convite:
    async with conexao(pool) as con:
        linha = await con.fetchrow(
            f"update convites set enviado_em = case when $2 then enviado_em end where id = $1 returning {_CONVITE}",
            convite_id,
            enviado,
        )
    return _convite(linha)
