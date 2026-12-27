"""`sessoes.test.ts` portado."""

import asyncio
from datetime import UTC, datetime, timedelta
from uuid import UUID

from criarce.banco import Pool
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso, acesso_da_sessao, criar_sessao, encerrar_sessao

from .conftest import Con


async def test_sessao_vale_ate_expirar_e_o_banco_guarda_so_o_hash(pool: Pool, con: Con, ana: UUID) -> None:
    hash_ = hash_token(await criar_sessao(pool, ana))
    assert await acesso_da_sessao(pool, hash_) == Acesso(ana, hash_)
    assert await con.fetchval("select token_hash from sessoes") == hash_
    await con.execute("update sessoes set expira_em = now() - interval '1 second'")
    assert await acesso_da_sessao(pool, hash_) is None


async def test_a_sessao_traz_o_tipo_e_o_encerramento_da_conta(pool: Pool, con: Con, ana: UUID) -> None:
    hash_ = hash_token(await criar_sessao(pool, ana))
    await con.execute("update users set tipo = 'mentor', acesso_encerrado_em = now()")
    assert await acesso_da_sessao(pool, hash_) == Acesso(ana, hash_, "mentor", True)


async def test_encerrar_bloqueia_o_acesso_e_mantem_o_hash_com_o_horario_da_primeira_saida(
    pool: Pool, con: Con, ana: UUID
) -> None:
    token, outra = await criar_sessao(pool, ana), await criar_sessao(pool, ana)
    await encerrar_sessao(pool, token)
    assert await acesso_da_sessao(pool, hash_token(token)) is None
    assert await acesso_da_sessao(pool, hash_token(outra))
    ler = "select * from sessoes where token_hash = $1"
    primeira = await con.fetchrow(ler, hash_token(token))
    assert primeira and primeira["encerrada_em"]
    await asyncio.sleep(0.005)
    await encerrar_sessao(pool, token)
    assert await con.fetchrow(ler, hash_token(token)) == primeira


async def test_cada_login_tem_hash_proprio_ligado_ao_mesmo_usuario_e_as_expiradas_permanecem(
    pool: Pool, con: Con, ana: UUID
) -> None:
    await criar_sessao(pool, ana)
    await con.execute("update sessoes set expira_em = now() - interval '1 second'")
    await criar_sessao(pool, ana)
    linhas = await con.fetch("select token_hash, user_id from sessoes")
    assert len({linha["token_hash"] for linha in linhas}) == 2
    assert [linha["user_id"] for linha in linhas] == [ana, ana]


async def test_dura_7_dias(pool: Pool, con: Con, ana: UUID) -> None:
    await criar_sessao(pool, ana)
    resta = await con.fetchval("select expira_em from sessoes") - datetime.now(UTC)
    assert timedelta(days=6.99) < resta <= timedelta(days=7)
