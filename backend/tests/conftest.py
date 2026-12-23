import asyncio
import json
import os
import shutil
import subprocess
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import asyncpg
import httpx
import pytest
from fastapi import FastAPI
from pydantic import BaseModel

from criarce.app import criar_app
from criarce.banco import Pool, criar_pool
from criarce.config import ler_config
from criarce.operacao.migrar import migrar
from criarce.operacao.preparar import preparar_chaves, preparar_login_do_app
from criarce.seguranca.chaves import Chaves

RAIZ = Path(__file__).parents[2]
PADRAO = "postgres://criarce:criarce@127.0.0.1:55432/criarce_test"
ORIGEM = "http://localhost:3000"
SEGREDO = "s" * 32
ENV = {
    "GOOGLE_CLIENT_ID": "cliente-ficticio.apps.googleusercontent.com",
    "GOOGLE_CLIENT_SECRET": "segredo-ficticio",
    "GOOGLE_REDIRECT_URI": f"{ORIGEM}/auth/google/callback",
    "TOKEN_ENCRYPTION_KEY": "ab" * 32,
    "SESSION_SECRET": SEGREDO,
    "APP_FRONTEND_URL": f"{ORIGEM}/planos",
    "RESEND_API_KEY": "chave-ficticia",
}

type Con = asyncpg.Connection[asyncpg.Record]


# Os testes criam e apagam bancos: só aceita servidor indicado por um banco terminado em `_test`.
def validar_url_teste(url: str, url_app: str | None) -> None:
    if not urlsplit(url).path.endswith("_test") or url == url_app:
        raise ValueError(
            "TEST_DATABASE_URL recusada: os testes esvaziam as tabelas, então o nome do banco deve terminar em _test "
            "e ser diferente de DATABASE_URL (ex.: criarce_test)."
        )


def trocar_banco(url: str, nome: str) -> str:
    return urlsplit(url)._replace(path=f"/{nome}").geturl()


async def executar(url: str, *comandos: str) -> None:
    con = await asyncpg.connect(url)
    try:
        for comando in comandos:
            await con.execute(comando)
    finally:
        await con.close()


@pytest.fixture(scope="session")
def servidor() -> str:
    url = os.environ.get("TEST_DATABASE_URL", PADRAO)
    validar_url_teste(url, os.environ.get("DATABASE_URL"))
    return url


@asynccontextmanager
async def banco_novo(servidor: str, modelo: str = "template1") -> AsyncIterator[str]:
    nome = f"criarce_{uuid.uuid4().hex[:12]}_test"
    await executar(servidor, f'create database {nome} template "{modelo}"')
    try:
        yield trocar_banco(servidor, nome)
    finally:
        await executar(servidor, f"drop database {nome} with (force)")


# Os papéis são do servidor inteiro: a senha de criarce_app volta ao que era no fim.
@pytest.fixture(scope="session")
def senha_preservada(servidor: str) -> Iterator[None]:
    async def ler() -> str | None:
        con = await asyncpg.connect(servidor)
        try:
            senha: str | None = await con.fetchval("select rolpassword from pg_authid where rolname = 'criarce_app'")
            return senha
        finally:
            await con.close()

    original = asyncio.run(ler())
    yield
    valor = f"'{original}'" if original else "null"
    asyncio.run(executar(servidor, f"alter role criarce_app password {valor}"))


@pytest.fixture(autouse=True)
def pasta_de_chaves(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    pasta = tmp_path / "chaves"
    monkeypatch.setenv("CHAVES_DIR", str(pasta))
    return pasta


@pytest.fixture
async def banco_vazio(servidor: str, senha_preservada: None) -> AsyncIterator[str]:
    async with banco_novo(servidor) as url:
        yield url


# Um banco migrado por sessão, copiado a cada teste.
@pytest.fixture(scope="session")
def modelo(servidor: str, senha_preservada: None, tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    nome = f"criarce_modelo_{uuid.uuid4().hex[:8]}_test"
    asyncio.run(executar(servidor, f"create database {nome}"))
    try:
        asyncio.run(migrar(trocar_banco(servidor, nome), tmp_path_factory.mktemp("modelo")))
        yield nome
    finally:
        asyncio.run(executar(servidor, f"drop database {nome} with (force)"))


@pytest.fixture
async def banco(servidor: str, modelo: str) -> AsyncIterator[str]:
    async with banco_novo(servidor, modelo) as url:
        yield url


@pytest.fixture
async def con(banco: str) -> AsyncIterator["asyncpg.Connection[asyncpg.Record]"]:
    conexao = await asyncpg.connect(banco)
    try:
        yield conexao
    finally:
        await conexao.close()


# As rotas rodam como criarce_app: um privilégio que falte reprova o teste.
@pytest.fixture
async def url_app(banco: str, con: Con, pasta_de_chaves: Path) -> str:
    await preparar_login_do_app(con, pasta_de_chaves)
    return banco.replace("criarce:criarce@", "criarce_app@")


@pytest.fixture
async def pool(url_app: str, pasta_de_chaves: Path) -> AsyncIterator[Pool]:
    env = {**ENV, "DATABASE_URL": url_app, "CHAVES_DIR": str(pasta_de_chaves)}
    async with criar_pool(ler_config(env)) as pool:
        yield pool


# As chaves como o `migrar` as deixa: o arquivo na pasta e a impressão no banco.
@pytest.fixture
async def chaves(con: Con, pasta_de_chaves: Path) -> Chaves:
    await con.execute("delete from security.chave_mestra")
    return await preparar_chaves(con, pasta_de_chaves)


# As linhas de uma tabela, da mais antiga para a mais nova, vistas pelo superusuário.
async def tabela(con: Con, nome: str) -> list[dict[str, Any]]:
    linhas = await con.fetch(f"select * from {nome} order by created_at")
    jsons = ("payload_delta", "metadata", "response_body", "payload", "payload_jsonb")
    return [{k: json.loads(v) if k in jsons and v else v for k, v in linha.items()} for linha in linhas]


@pytest.fixture
def banco_migrado_pelo_drizzle(banco_vazio: str) -> str:
    npx = shutil.which("npx")
    assert npx, "Instale o Node e rode `npm ci` na raiz do repositório."
    ambiente = {**os.environ, "DATABASE_URL": banco_vazio}
    subprocess.run([npx, "--no-install", "drizzle-kit", "migrate"], cwd=RAIZ, env=ambiente, check=True)
    return banco_vazio


class Corpo(BaseModel):
    numero: int


@pytest.fixture
def app() -> FastAPI:
    env = {"AUTH_DESATIVADA": "1", "DATABASE_URL": "postgres://criarce:x@127.0.0.1:1/criarce_test"}
    aplicacao = criar_app(ler_config(env))

    @aplicacao.post("/teste")
    async def teste(corpo: Corpo) -> None:
        return None

    return aplicacao


@pytest.fixture
async def cliente(app: FastAPI) -> AsyncIterator[httpx.AsyncClient]:
    async with app.router.lifespan_context(app):
        transporte = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transporte, base_url="http://teste") as http:
            yield http
