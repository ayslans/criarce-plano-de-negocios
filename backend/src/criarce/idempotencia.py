"""Executor de gravações idempotentes, com ledger e auditoria."""

import json
import re
import uuid
from collections.abc import Awaitable, Callable
from contextlib import suppress
from dataclasses import dataclass, field
from typing import Literal

import asyncpg

from criarce.banco import Conexao, Pool, com_conta
from criarce.erros import Conflito, sem_mensagem
from criarce.seguranca.canonico import hash_requisicao
from criarce.seguranca.conta import Conta, ContaMudou, travar_participacao


@dataclass(frozen=True)
class Pedido:
    operacao: str
    chave: str
    conteudo: object = field(repr=False)
    correlation_id: uuid.UUID = field(default_factory=uuid.uuid4)


@dataclass(frozen=True)
class Evento:
    tipo: str
    payload: dict[str, str]


@dataclass(frozen=True)
class Efeito:
    # Nulo no que não está em `entities.entity_registry`.
    entity_id: uuid.UUID | None
    versao: int
    status: int
    antes: str | None
    depois: str
    delta: dict[str, str] = field(default_factory=dict)
    evento: Evento | None = None


@dataclass(frozen=True)
class Recusa:
    motivo: str
    status: int


@dataclass(frozen=True)
class Gravado:
    tipo: Literal["executado", "repetido"]
    status: int
    entity_id: uuid.UUID | None
    versao: int


@dataclass(frozen=True)
class Pendente:
    status: int = 202


@dataclass(frozen=True)
class EmAndamento:
    esperar_s: int
    status: int = 409


@dataclass(frozen=True)
class Divergente:
    status: int = 409


type Resultado = Gravado | Recusa | Pendente | EmAndamento | Divergente
type Executar = Callable[[Conexao], Awaitable[Efeito | Recusa]]

FORMATO_CHAVE = re.compile("[A-Za-z0-9:_-]{16,128}")
_LIMITE_TENTATIVAS = 5
_LEASE = "now() + interval '2 minutes'"
_DA_CHAVE = "account_hash = $1 and operation = $2 and idempotency_key = $3"


@dataclass(frozen=True)
class _Contexto:
    conta: Conta
    pedido: Pedido
    request_hash: str

    @property
    def chave(self) -> tuple[str, str, str]:
        return self.conta.account_hash, self.pedido.operacao, self.pedido.chave


class _Desfazer(Exception):
    def __init__(self, recusa: Recusa) -> None:
        super().__init__()
        self.recusa = recusa


async def _auditar(con: Conexao, ctx: _Contexto, outcome: str, tx_id: uuid.UUID | None = None, **metadata: str) -> None:
    await con.execute(
        "insert into audit.agent_action_log"
        " (account_hash, action_name, idempotency_key, request_hash, correlation_id, outcome, tx_id, metadata)"
        " values ($1, $2, $3, $4, $5, $6, $7, $8)",
        *ctx.chave,
        ctx.request_hash,
        ctx.pedido.correlation_id,
        outcome,
        tx_id,
        json.dumps(metadata),
    )


# O savepoint desfaz o que o efeito gravou antes de recusar, inclusive depois de um erro de SQL capturado por ele.
async def _tentar(con: Conexao, efeito: Executar) -> Efeito | Recusa:
    try:
        async with con.transaction():
            r = await efeito(con)
            if isinstance(r, Recusa):
                raise _Desfazer(r)
            return r
    except _Desfazer as desfeito:
        return desfeito.recusa


# Efeito, ledger, evento, chave concluída e auditoria, na transação do claim.
async def _concluir(con: Conexao, ctx: _Contexto, efeito: Executar) -> Resultado:
    r = await _tentar(con, efeito)
    tx_id = uuid.uuid4()
    feito = r if isinstance(r, Efeito) else None
    await con.execute(
        "insert into ledger.transactions (account_hash, operation, idempotency_key, request_hash, tx_id,"
        " correlation_id, actor_type, actor_id, status, entity_id, payload_delta, before_state_hash, after_state_hash)"
        " values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
        *ctx.chave,
        ctx.request_hash,
        tx_id,
        ctx.pedido.correlation_id,
        ctx.conta.ator_tipo,
        ctx.conta.ator_id,
        "committed" if feito else "rejected",
        feito and feito.entity_id,
        json.dumps(feito.delta if feito else {}),
        feito and feito.antes,
        feito and feito.depois,
    )
    fechar = (
        "update idempotency.keys set tx_id = $4, response_status = $5, locked_until = null, state = $6,"
        f" response_body = $7, last_error_code = $8 where {_DA_CHAVE}"
    )
    if isinstance(r, Recusa):
        await con.execute(fechar, *ctx.chave, tx_id, r.status, "failed_terminal", None, r.motivo)
        await _auditar(con, ctx, "denied", tx_id, motivo=r.motivo)
        return r

    if r.evento:
        await con.execute(
            "insert into ledger.outbox_events (account_hash, tx_id, event_type, payload) values ($1, $2, $3, $4)",
            ctx.conta.account_hash,
            tx_id,
            r.evento.tipo,
            json.dumps(r.evento.payload),
        )
    # Os nomes do JSON são os das chaves já gravadas pelo backend anterior: o reenvio precisa lê-las.
    corpo = json.dumps({"entityId": str(r.entity_id) if r.entity_id else None, "versao": r.versao})
    await con.execute(fechar, *ctx.chave, tx_id, r.status, "succeeded", corpo, None)
    await _auditar(con, ctx, "executed", tx_id)
    return Gravado("executado", r.status, r.entity_id, r.versao)


def _repetido(chave: asyncpg.Record) -> Gravado:
    corpo = json.loads(chave["response_body"])
    entity_id = uuid.UUID(corpo["entityId"]) if corpo["entityId"] else None
    return Gravado("repetido", chave["response_status"], entity_id, corpo["versao"])


# Matriz da seção 6.2 da política para uma chave que já existe.
async def _reencontrar(con: Conexao, ctx: _Contexto, efeito: Executar) -> Resultado:
    # `esperar_s` é nulo quando o lease venceu.
    chave = await con.fetchrow(
        "select request_hash, state, response_status, response_body, last_error_code, attempt_count,"
        " case when locked_until > now()"
        " then least(120, ceil(extract(epoch from locked_until - now())))::int end as esperar_s"
        f" from idempotency.keys where {_DA_CHAVE} for update",
        *ctx.chave,
    )
    assert chave
    estado = chave["state"]
    if chave["request_hash"] != ctx.request_hash:
        await _auditar(con, ctx, "conflict_mismatch")
        return Divergente()
    if estado == "succeeded":
        await _auditar(con, ctx, "replayed")
        return _repetido(chave)
    if estado == "failed_terminal":
        await _auditar(con, ctx, "replayed")
        return Recusa(chave["last_error_code"] or "falha_terminal", chave["response_status"] or 409)
    if estado == "awaiting_approval":
        await _auditar(con, ctx, "paused_hitl")
        return Pendente()
    if estado == "processing" and chave["esperar_s"] is not None:
        await _auditar(con, ctx, "dedup_blocked")
        return EmAndamento(chave["esperar_s"])
    if chave["attempt_count"] >= _LIMITE_TENTATIVAS:
        recusa = Recusa("limite_de_tentativas", 409)
        await con.execute(
            "update idempotency.keys set state = 'failed_terminal', response_status = $4, last_error_code = $5,"
            f" locked_until = null where {_DA_CHAVE}",
            *ctx.chave,
            recusa.status,
            recusa.motivo,
        )
        await _auditar(con, ctx, "denied", motivo=recusa.motivo)
        return recusa
    await con.execute(
        "update idempotency.keys set state = 'processing', attempt_count = attempt_count + 1,"
        f" locked_until = {_LEASE} where {_DA_CHAVE}",
        *ctx.chave,
    )
    return await _concluir(con, ctx, efeito)


# Com a mesma chave em outra transação aberta, o insert espera ela terminar:
# confirmada, há conflito; desfeita, este claim vale.
async def _reivindicar(con: Conexao, ctx: _Contexto, efeito: Executar) -> Resultado:
    nova = await con.fetchval(
        "insert into idempotency.keys (account_hash, operation, idempotency_key, request_hash, state, locked_until)"
        f" values ($1, $2, $3, $4, 'processing', {_LEASE}) on conflict do nothing returning true",
        *ctx.chave,
        ctx.request_hash,
    )
    return await (_concluir if nova else _reencontrar)(con, ctx, efeito)


def _do_pedido(conta: Conta, pedido: Pedido) -> _Contexto:
    if not FORMATO_CHAVE.fullmatch(pedido.chave):
        raise ValueError("Chave de idempotência fora do formato")
    return _Contexto(conta, pedido, hash_requisicao(conta.dek, pedido.operacao, pedido.conteudo))


async def ja_gravado(pool: Pool, conta: Conta, pedido: Pedido) -> Gravado | None:
    """O que a mesma chave, com o mesmo conteúdo, já gravou nesta conta. Não executa nada."""
    ctx = _do_pedido(conta, pedido)
    async with com_conta(pool, conta.account_hash) as con:
        chave = await con.fetchrow(
            f"select response_status, response_body from idempotency.keys where {_DA_CHAVE}"
            " and request_hash = $4 and state = 'succeeded'",
            *ctx.chave,
            ctx.request_hash,
        )
        if not chave:
            return None
        await _auditar(con, ctx, "replayed")
    return _repetido(chave)


async def executar(pool: Pool, conta: Conta, pedido: Pedido, efeito: Executar) -> Resultado:
    """O efeito usa só a conexão recebida: pedir outra pode travar o pool.

    Lança `ContaMudou`, sem gravar nada, se a participação da pessoa mudou depois de a conta ser aberta.
    Um `Conflito` do efeito também desfaz tudo e deixa a chave livre: ao contrário da `Recusa`, repetir o pedido o
    avalia de novo. Só a auditoria o registra.
    """
    ctx = _do_pedido(conta, pedido)
    try:
        async with com_conta(pool, conta.account_hash) as con:
            await travar_participacao(con, conta)
            return await _reivindicar(con, ctx, efeito)
    except ContaMudou:
        raise
    except Exception as erro:
        # Só o código: a mensagem do banco pode citar os valores da consulta.
        dados = sem_mensagem(erro)
        # Se o registro também falhar, o erro original é o que importa a quem chamou.
        with suppress(Exception):
            async with com_conta(pool, conta.account_hash) as con:
                if isinstance(erro, Conflito):
                    await _auditar(con, ctx, "denied", motivo=erro.motivo)
                else:
                    await _auditar(con, ctx, "error", codigo=dados.get("code", dados["name"]))
        raise


async def auditar_recusa(pool: Pool, conta: Conta, acao: str, motivo: str, chave: str | None = None) -> None:
    # Chave fora do formato é texto livre de quem chamou: pode conter dado pessoal.
    guardada = chave if chave and FORMATO_CHAVE.fullmatch(chave) else None
    async with com_conta(pool, conta.account_hash) as con:
        await con.execute(
            "insert into audit.agent_action_log"
            " (account_hash, idempotency_key, correlation_id, action_name, outcome, metadata)"
            " values ($1, $2, $3, $4, 'denied', $5)",
            conta.account_hash,
            guardada,
            uuid.uuid4(),
            acao,
            json.dumps({"motivo": motivo}),
        )
