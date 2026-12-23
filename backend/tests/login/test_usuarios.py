"""`usuarios.test.ts` portado."""

import asyncio
import os
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest

from criarce.banco import Pool
from criarce.login.cripto import decifrar
from criarce.login.usuarios import ContaEmConflito, LoginGoogle, gravar_login_google

from .conftest import Con

CHAVE = os.urandom(32)
LOGIN = LoginGoogle(
    sub="sub-1",
    email="ana@exemplo.com",
    nome="Ana",
    avatar_url="https://exemplo.com/ana.png",
    access_token="token-de-acesso",
    refresh_token=None,
    expira_em=datetime.now(UTC) + timedelta(hours=1),
    escopo="openid email profile",
)


async def tudo(con: Con) -> list[object]:
    return [await con.fetch("select * from users"), await con.fetch("select * from oauth_accounts")]


async def test_primeiro_login_cria_um_usuario_e_um_vinculo_com_tokens_cifrados(pool: Pool, con: Con) -> None:
    await gravar_login_google(pool, LOGIN, CHAVE)
    cifrado = await con.fetchval("select access_token_encrypted from oauth_accounts")
    assert await con.fetchval("select count(*) from users") == 1
    assert LOGIN.access_token not in cifrado
    assert decifrar(cifrado, CHAVE) == LOGIN.access_token
    assert LOGIN.access_token not in repr(LOGIN)


async def test_login_seguinte_nao_duplica_atualiza_o_access_token_e_preserva_o_refresh_token(
    pool: Pool, con: Con
) -> None:
    id_ = await gravar_login_google(pool, replace(LOGIN, refresh_token="r1"), CHAVE)
    assert await gravar_login_google(pool, replace(LOGIN, access_token="novo"), CHAVE) == id_
    (conta,) = await con.fetch("select * from oauth_accounts")
    assert decifrar(conta["access_token_encrypted"], CHAVE) == "novo"
    assert decifrar(conta["refresh_token_encrypted"], CHAVE) == "r1"


async def test_login_seguinte_atualiza_nome_e_foto_do_usuario(pool: Pool, con: Con) -> None:
    await gravar_login_google(pool, LOGIN, CHAVE)
    await gravar_login_google(pool, replace(LOGIN, nome="Ana Lima", avatar_url=None), CHAVE)
    (usuario,) = await con.fetch("select name, avatar_url from users")
    assert tuple(usuario) == ("Ana Lima", None)


async def test_reutiliza_o_usuario_de_mesmo_email_sem_diferenciar_maiusculas(pool: Pool, con: Con) -> None:
    id_ = await con.fetchval("insert into users (email, email_verified) values ('ana@exemplo.com', true) returning id")
    assert await gravar_login_google(pool, replace(LOGIN, email="Ana@Exemplo.com"), CHAVE) == id_


async def test_usuario_de_mesmo_email_ainda_nao_verificado_nao_e_assumido_e_nada_e_gravado(
    pool: Pool, con: Con
) -> None:
    await con.execute("insert into users (email, email_verified) values ('ana@exemplo.com', false)")
    antes = await tudo(con)
    with pytest.raises(ContaEmConflito):
        await gravar_login_google(pool, LOGIN, CHAVE)
    assert await tudo(con) == antes


async def test_mesmo_sub_com_outro_email_continua_sendo_o_mesmo_usuario_e_o_email_acompanha(
    pool: Pool, con: Con
) -> None:
    id_ = await gravar_login_google(pool, LOGIN, CHAVE)
    assert await gravar_login_google(pool, replace(LOGIN, email="Novo@Exemplo.com"), CHAVE) == id_
    assert [u["email"] for u in await con.fetch("select email from users")] == ["novo@exemplo.com"]


async def test_email_novo_que_ja_e_de_outro_usuario_nao_e_copiado(pool: Pool, con: Con) -> None:
    id_ = await gravar_login_google(pool, LOGIN, CHAVE)
    await con.execute("insert into users (email, email_verified) values ('bia@exemplo.com', true)")
    assert await gravar_login_google(pool, replace(LOGIN, email="bia@exemplo.com", nome="Ana B"), CHAVE) == id_
    ana = await con.fetchrow("select email, name from users where id = $1", id_)
    assert ana and tuple(ana) == ("ana@exemplo.com", "Ana B")


async def test_outra_conta_google_com_o_mesmo_email_nao_assume_o_usuario_e_nada_e_gravado(pool: Pool, con: Con) -> None:
    await gravar_login_google(pool, LOGIN, CHAVE)
    antes = await tudo(con)
    with pytest.raises(ContaEmConflito) as erro:
        await gravar_login_google(pool, replace(LOGIN, sub="sub-2", nome="Outra", avatar_url=None), CHAVE)
    assert "sub-" not in str(erro.value) and "@" not in str(erro.value)
    assert await tudo(con) == antes


async def test_primeiros_logins_simultaneos_do_mesmo_sub_geram_um_usuario_e_um_vinculo(pool: Pool, con: Con) -> None:
    # Abre as conexões do pool antes: sem isso os logins podem ser atendidos em fila.
    await asyncio.gather(*(pool.execute("select pg_sleep(0.05)") for _ in range(5)))
    ids = await asyncio.gather(*(gravar_login_google(pool, LOGIN, CHAVE) for _ in range(5)))
    assert len(set(ids)) == 1
    assert await con.fetchval("select count(*) from users") == 1
    assert await con.fetchval("select count(*) from oauth_accounts") == 1
