"""Conta de cada pedido: hash, chave de cifra e ator. Conteúdo de plano só é lido ou gravado com ela.

`abrir_conta` é o único ponto que decide qual vale: a da equipe ativa ou a da pessoa.
"""

import base64
import json
import os
import uuid
from collections.abc import Awaitable, Callable, Iterable
from dataclasses import dataclass, field
from typing import Literal
from uuid import UUID

import asyncpg

from criarce.banco import Conexao, Pool, com_conta, com_provisionamento, conexao
from criarce.erros import ChaveMestraError, ContaInativaError, em_andamento, fora_da_equipe
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves, account_hash, impressao_da_chave
from criarce.seguranca.envelope import abrir, selar

SEM_LOGIN = "sem-login"


@dataclass(frozen=True)
class Conta:
    account_hash: str
    dek: bytes = field(repr=False)
    ator_tipo: Literal["user", "system"]
    ator_id: str
    # Quem pediu, para conferir a participação ao gravar. Nulo sem login.
    usuario_id: UUID | None = None
    # Preenchido quando a conta é a da equipe.
    equipe_id: UUID | None = None


class ContaMudou(Exception):
    """A participação mudou depois de a conta ser aberta. `entrou`: a conta era a pessoal, e agora há equipe."""

    def __init__(self, entrou: bool) -> None:
        super().__init__("A conta do pedido mudou")
        self.entrou = entrou


# Só o sucesso é memorizado. O pool é um por processo e não aceita referência fraca.
_conferidas: dict[Pool, str] = {}


async def conferir_chave_mestra(pool: Pool, chaves: Chaves) -> None:
    impressao = impressao_da_chave(chaves)
    if _conferidas.get(pool) == impressao:
        return
    async with com_conta(pool, account_hash(chaves, SEM_LOGIN)) as con:
        gravada = await con.fetchval("select impressao from security.chave_mestra")
    if gravada != impressao:
        raise ChaveMestraError
    _conferidas[pool] = impressao


async def _ler(con: Conexao, conta: str) -> asyncpg.Record | None:
    return await con.fetchrow("select status, kms_key_ref from security.accounts where account_hash = $1", conta)


async def _abrir(
    pool: Pool, chaves: Chaves, sujeito: str, acesso: Acesso | None, equipe_id: UUID | None = None
) -> Conta:
    conta = account_hash(chaves, sujeito)
    contexto = f"dek|{conta}"

    async with com_conta(pool, conta) as con:
        linha = await _ler(con, conta)
    if not linha:
        selada = base64.b64encode(selar(os.urandom(32), chaves.cifra, contexto)).decode()
        async with com_provisionamento(pool, conta) as con:
            await con.execute(
                "insert into security.accounts (account_hash, external_subject_ref, kms_key_ref) values ($1, $2, $3)"
                " on conflict do nothing",
                conta,
                sujeito,
                selada,
            )
            linha = await _ler(con, conta)
    # O sujeito já existe com outro hash: a conta nasceu com outra chave mestra.
    if not linha:
        raise ChaveMestraError
    if linha["status"] != "active":
        # Confirma a auditoria antes de lançar; na mesma transação, o erro a desfaria.
        async with com_conta(pool, conta) as con:
            await con.execute(
                "insert into audit.agent_action_log (account_hash, correlation_id, action_name, outcome, metadata)"
                " values ($1, $2, 'conta.abrir', 'denied', $3)",
                conta,
                uuid.uuid4(),
                json.dumps({"motivo": "conta_inativa"}),
            )
        raise ContaInativaError
    return Conta(
        account_hash=conta,
        dek=abrir(base64.b64decode(linha["kms_key_ref"] or ""), chaves.cifra, contexto),
        ator_tipo="user" if acesso else "system",
        ator_id=acesso.sessao_hash if acesso else SEM_LOGIN,
        usuario_id=acesso.usuario_id if acesso else None,
        equipe_id=equipe_id,
    )


async def abrir_conta_pessoal(pool: Pool, chaves: Chaves, acesso: Acesso | None) -> Conta:
    return await _abrir(pool, chaves, str(acesso.usuario_id) if acesso else SEM_LOGIN, acesso)


def sujeito_da_equipe(equipe_id: UUID) -> str:
    return f"equipe:{equipe_id}"


async def abrir_conta_da_equipe(pool: Pool, chaves: Chaves, equipe_id: UUID, acesso: Acesso | None) -> Conta:
    """Não confere a participação: quem chama já a conhece."""
    return await _abrir(pool, chaves, sujeito_da_equipe(equipe_id), acesso, equipe_id)


# Com o papel do app ou o das gravações: os dois leem estas colunas.
_EQUIPE_ATIVA = "select equipe_id from equipe_pessoas where usuario_id = $1 and saida_em is null"


async def abrir_conta(pool: Pool, chaves: Chaves, acesso: Acesso | None) -> Conta:
    if not acesso:
        return await abrir_conta_pessoal(pool, chaves, None)
    async with conexao(pool) as con:
        equipe_id: UUID | None = await con.fetchval(_EQUIPE_ATIVA, acesso.usuario_id)
    if not equipe_id:
        return await abrir_conta_pessoal(pool, chaves, acesso)
    return await abrir_conta_da_equipe(pool, chaves, equipe_id, acesso)


async def na_conta_atual[T](abrir: Callable[[], Awaitable[Conta]], gravar: Callable[[Conta], Awaitable[T]]) -> T:
    """Refaz a gravação na conta da equipe se a pessoa entrou durante o pedido, e a recusa se ela saiu."""
    for _ in range(3):
        try:
            return await gravar(await abrir())
        except ContaMudou as mudou:
            if not mudou.entrou:
                raise fora_da_equipe() from None
    raise em_andamento(1)


# Ordem das travas, a mesma em toda transação, para que nenhuma espere outra em círculo:
#   1. linha de `equipes`; 2. e-mail do convite, trava consultiva; 3. linha de `convites`;
#   4. pessoas, aqui, em ordem de id; 5. linha de `users`; 6. `vinculos`;
#   7. linha do plano, em `entities.entity_registry`.
# O `equipe_id` de um convite não muda: leia-o sem trava para travar a equipe primeiro.
_TRAVA = "hashtextextended('participacao:' || $1::text, 0)"


async def travar_pessoas(con: Conexao, ids: Iterable[UUID]) -> None:
    """Para mudar a participação ou o tipo: espera as gravações em curso dessas pessoas e segura as próximas."""
    for usuario_id in sorted(set(ids)):
        await con.execute(f"select pg_advisory_xact_lock({_TRAVA})", str(usuario_id))


async def travar_participacao(con: Conexao, conta: Conta) -> None:
    """Até o fim da transação, a participação não muda. Lança `ContaMudou` se já mudou."""
    if not conta.usuario_id:
        return
    await con.execute(f"select pg_advisory_xact_lock_shared({_TRAVA})", str(conta.usuario_id))
    # Em outra instrução: em READ COMMITTED, só ela enxerga o que foi confirmado durante a espera.
    if await con.fetchval(_EQUIPE_ATIVA, conta.usuario_id) != conta.equipe_id:
        raise ContaMudou(entrou=conta.equipe_id is None)
