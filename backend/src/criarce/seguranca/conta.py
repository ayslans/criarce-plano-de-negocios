"""Conta de quem pede: hash, chave de cifra e ator. Conteúdo de plano só é lido ou gravado com ela."""

import base64
import json
import os
import uuid
from dataclasses import dataclass, field
from typing import Literal

import asyncpg

from criarce.banco import Conexao, Pool, com_conta, com_provisionamento
from criarce.erros import ChaveMestraError, ContaInativaError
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


async def abrir_conta(pool: Pool, chaves: Chaves, acesso: Acesso | None) -> Conta:
    sujeito = str(acesso.usuario_id) if acesso else SEM_LOGIN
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
    )
