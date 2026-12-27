"""Sessões de 7 dias. O banco guarda só o hash do token."""

import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from criarce.banco import Pool, conexao
from criarce.login.cripto import hash_token

VALIDADE_SESSAO_S = 7 * 24 * 60 * 60


type Tipo = Literal["startup", "mentor", "criarce"]


# O UUID é o mesmo em todos os logins da pessoa; o hash é de um login só.
@dataclass(frozen=True)
class Acesso:
    usuario_id: UUID
    sessao_hash: str
    # Lidos do banco a cada pedido; o token não os leva.
    tipo: Tipo = "startup"
    encerrado: bool = False


async def criar_sessao(pool: Pool, usuario_id: UUID) -> str:
    token = secrets.token_urlsafe(32)
    expira_em = datetime.now(UTC) + timedelta(seconds=VALIDADE_SESSAO_S)
    async with conexao(pool) as con:
        await con.execute(
            "insert into sessoes (token_hash, user_id, expira_em) values ($1, $2, $3)",
            hash_token(token),
            usuario_id,
            expira_em,
        )
    return token


async def acesso_da_sessao(pool: Pool, sessao_hash: str) -> Acesso | None:
    async with conexao(pool) as con:
        linha = await con.fetchrow(
            """
            select s.user_id, s.token_hash, u.tipo, u.acesso_encerrado_em is not null as encerrado
            from sessoes s join users u on u.id = s.user_id
            where s.token_hash = $1 and s.expira_em > $2 and s.encerrada_em is null
            """,
            sessao_hash,
            datetime.now(UTC),
        )
    return Acesso(linha["user_id"], linha["token_hash"], linha["tipo"], linha["encerrado"]) if linha else None


async def encerrar_sessao(pool: Pool, token: str) -> None:
    async with conexao(pool) as con:
        await con.execute(
            "update sessoes set encerrada_em = $1 where token_hash = $2 and encerrada_em is null",
            datetime.now(UTC),
            hash_token(token),
        )
