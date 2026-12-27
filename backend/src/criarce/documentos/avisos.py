"""Os avisos por e-mail de parecer novo e de lista de compras nova: a fila é o outbox, lida por cada réplica da API."""

import asyncio
import json
import logging
from dataclasses import dataclass
from uuid import UUID

import httpx

from criarce.banco import Conexao, Pool, assumir_conta, assumir_fila, conexao, voltar_ao_app
from criarce.config import ConfigLogin
from criarce.documentos import NOMES
from criarce.erros import sem_mensagem
from criarce.login.dependencias import origem_do_app
from criarce.login.email import pedir_envio

log = logging.getLogger("criarce")

PARECER = "parecer.registrado"
LISTA = "lista.enviada"
# Minutos até a próxima tentativa, a contar da reserva. O último é só o tempo de uma réplica que parou no meio dela.
_ESPERAS_MIN = (2, 10, 60, 360, 10)
# A chave já foi usada para esta pessoa, com outro endereço: ela recebeu o aviso.
_JA_ENTREGUE = "invalid_idempotent_request"


@dataclass(frozen=True)
class _Reserva:
    evento_id: UUID
    account_hash: str
    tipo: str
    payload: dict[str, str]
    tentativa: int


@dataclass(frozen=True)
class _Aviso:
    assunto: str
    texto: str
    pessoas: list[tuple[UUID, str]]


# O Resend reconhece a chave repetida por 24 horas: depois de 23, uma nova tentativa poderia avisar duas vezes.
async def _reservar(con: Conexao) -> tuple[bool, _Reserva | None]:
    """Se havia um evento vencido, e a reserva dele. Sem reserva, ele se esgotou e foi encerrado."""
    linha = await con.fetchrow(
        "select event_id, account_hash, event_type, payload, attempts,"
        " attempts >= $2 or (attempts > 0 and created_at < now() - interval '23 hours') as esgotado"
        " from ledger.outbox_events where status = 'pending' and next_retry_at <= now() and event_type = any($1)"
        " order by next_retry_at limit 1 for update skip locked",
        [PARECER, LISTA],
        len(_ESPERAS_MIN),
    )
    if not linha:
        return False, None
    if linha["esgotado"]:
        await con.execute(
            "update ledger.outbox_events set status = 'dead_letter', last_error = coalesce(last_error, 'sem_resposta')"
            " where event_id = $1",
            linha["event_id"],
        )
        return True, None
    await con.execute(
        "update ledger.outbox_events set attempts = attempts + 1, next_retry_at = now() + make_interval(mins => $2)"
        " where event_id = $1",
        linha["event_id"],
        _ESPERAS_MIN[linha["attempts"]],
    )
    payload = json.loads(linha["payload"])
    return True, _Reserva(linha["event_id"], linha["account_hash"], linha["event_type"], payload, linha["attempts"] + 1)


async def _do_parecer(con: Conexao, reserva: _Reserva) -> tuple[UUID, str, str]:
    envio = await con.fetchrow(
        "select e.equipe_id, e.tipo from entities.pareceres p"
        " join entities.documento_envios e on e.account_hash = p.account_hash and e.id = p.envio_id where p.id = $1",
        UUID(reserva.payload["parecer"]),
    )
    assert envio
    texto = f"A sua equipe recebeu um parecer sobre o {NOMES[envio['tipo']]}. Ele está em Meus documentos."
    return envio["equipe_id"], "Há um parecer novo na Jornada Hard", texto


async def _da_lista(con: Conexao, reserva: _Reserva) -> tuple[UUID, str, str]:
    equipe_id: UUID | None = await con.fetchval(
        "select equipe_id from entities.lista_versoes where account_hash = $1 and numero = $2",
        reserva.account_hash,
        int(reserva.payload["lista"]),
    )
    assert equipe_id
    texto = "A sua equipe recebeu uma lista de compras. Ela está em Meus documentos."
    return equipe_id, "Há uma lista de compras nova na Jornada Hard", texto


# Lidos na hora do envio: quem saiu da equipe não recebe, e quem trocou de endereço recebe no novo.
async def _montar(con: Conexao, reserva: _Reserva) -> _Aviso:
    await assumir_conta(con, "app_agent_rw", reserva.account_hash)
    equipe_id, assunto, texto = await (_do_parecer if reserva.tipo == PARECER else _da_lista)(con, reserva)
    await voltar_ao_app(con)
    pessoas = await con.fetch(
        "select u.id, u.email from equipe_pessoas p join users u on u.id = p.usuario_id"
        " where p.equipe_id = $1 and p.saida_em is null order by p.entrada_em, u.id",
        equipe_id,
    )
    return _Aviso(assunto, texto, [(pessoa["id"], pessoa["email"]) for pessoa in pessoas])


async def _concluir(con: Conexao, reserva: _Reserva, erro: str | None) -> None:
    situacao = "published" if not erro else "dead_letter" if reserva.tentativa >= len(_ESPERAS_MIN) else "pending"
    await con.execute(
        "update ledger.outbox_events set status = $2, last_error = $3,"
        " published_at = case when $2 = 'published' then now() end where event_id = $1",
        reserva.evento_id,
        situacao,
        erro,
    )


async def processar_um(pool: Pool, http: httpx.AsyncClient, login: ConfigLogin) -> bool:
    """Falso com a fila vazia. Nenhuma conexão fica presa enquanto o Resend responde."""
    async with conexao(pool) as con, con.transaction():
        await assumir_fila(con)
        havia, reserva = await _reservar(con)
    if not reserva:
        return havia
    async with conexao(pool) as con, con.transaction():
        aviso = await _montar(con, reserva)

    link = f"{origem_do_app(login.app_url)}/planos"
    prefixo = "parecer" if reserva.tipo == PARECER else "lista"
    erro: str | None = None
    for usuario_id, email in aviso.pessoas:
        falha = await pedir_envio(
            http,
            login.resend_api_key or "",
            login.resend_from,
            email,
            aviso.assunto,
            f"{aviso.texto}\n\n{link}",
            f'<p>{aviso.texto}</p><p><a href="{link}">{link}</a></p>',
            f"{prefixo}/{reserva.evento_id}/{usuario_id}",
        )
        erro = falha if falha and falha != _JA_ENTREGUE else erro

    async with conexao(pool) as con, con.transaction():
        await assumir_fila(con)
        await _concluir(con, reserva, erro)
    return True


async def vigiar(pool: Pool, http: httpx.AsyncClient, login: ConfigLogin, intervalo_s: float = 30) -> None:
    while True:
        await asyncio.sleep(intervalo_s)
        try:
            while await processar_um(pool, http, login):
                pass
        except Exception as erro:  # noqa: BLE001
            log.error("Falha ao enviar os avisos %s", sem_mensagem(erro))
