import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import AsyncExitStack
from http.cookiejar import CookieJar, DefaultCookiePolicy
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg
import httpx
import pytest

from criarce.app import criar_app
from criarce.banco import Pool, criar_pool
from criarce.config import ler_config
from criarce.login.dependencias import AcessoAtual
from criarce.login.sessoes import criar_sessao
from criarce.operacao.preparar import preparar_login_do_app

ORIGEM = "http://localhost:3000"
SEGREDO = "s" * 32
EMAIL = "ana@exemplo.com"
SENHA = "senha-de-teste-é"
CODE = "code-sigiloso"
TOKEN_GOOGLE = "token-de-acesso-sigiloso"
FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x"
ENV = {
    "GOOGLE_CLIENT_ID": "cliente-ficticio.apps.googleusercontent.com",
    "GOOGLE_CLIENT_SECRET": "segredo-ficticio",
    "GOOGLE_REDIRECT_URI": f"{ORIGEM}/auth/google/callback",
    "TOKEN_ENCRYPTION_KEY": "ab" * 32,
    "SESSION_SECRET": SEGREDO,
    "APP_FRONTEND_URL": f"{ORIGEM}/planos",
    "RESEND_API_KEY": "chave-ficticia",
}

type Subir = Callable[..., Awaitable[httpx.AsyncClient]]
type Con = asyncpg.Connection[asyncpg.Record]


class Externo:
    """Google e Resend: responde o que o teste enfileirou e guarda os pedidos."""

    def __init__(self) -> None:
        self.pedidos: list[httpx.Request] = []
        self.respostas: list[httpx.Response | Exception] = []

    def __call__(self, pedido: httpx.Request) -> httpx.Response:
        self.pedidos.append(pedido)
        if not self.respostas:
            assert pedido.url.host == "api.resend.com", "chamada inesperada"
            return httpx.Response(200, json={"id": "envio-1"})
        resposta = self.respostas.pop(0)
        if isinstance(resposta, Exception):
            raise resposta
        return resposta

    @property
    def email(self) -> Any:
        return json.loads(self.pedidos[-1].content)


@pytest.fixture
def externo() -> Externo:
    return Externo()


# As rotas rodam como criarce_app: um privilégio que falte reprova o teste.
@pytest.fixture
async def url_app(banco: str, con: Con, pasta_de_chaves: Path) -> str:
    await preparar_login_do_app(con, pasta_de_chaves)
    return banco.replace("criarce:criarce@", "criarce_app@")


@pytest.fixture
async def subir(url_app: str, pasta_de_chaves: Path, externo: Externo) -> AsyncIterator[Subir]:
    async with AsyncExitStack() as pilha:

        async def _subir(**env: str) -> httpx.AsyncClient:
            app = criar_app(ler_config({**ENV, "DATABASE_URL": url_app, "CHAVES_DIR": str(pasta_de_chaves), **env}))

            @app.api_route("/api/eu-teste", methods=["GET", "POST", "PATCH", "DELETE"])
            async def eu(acesso: AcessoAtual) -> dict[str, Any]:
                return {"acesso": acesso}

            @app.get("/api/falha-teste")
            async def falha(acesso: AcessoAtual) -> None:
                raise RuntimeError("falha da tarefa")

            await pilha.enter_async_context(app.router.lifespan_context(app))
            app.state.http = await pilha.enter_async_context(
                httpx.AsyncClient(transport=httpx.MockTransport(externo), timeout=app.state.http.timeout)
            )
            # Sem guardar cookies: cada teste diz o que o navegador mandaria.
            # O Host chega sem a porta, como o Nginx encaminha: nenhum destino pode sair da URL do pedido.
            sem_cookies = CookieJar(DefaultCookiePolicy(allowed_domains=[]))
            return await pilha.enter_async_context(
                httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app), base_url="http://localhost", cookies=sem_cookies
                )
            )

        yield _subir


@pytest.fixture
async def cliente(subir: Subir) -> httpx.AsyncClient:
    return await subir()


@pytest.fixture
async def pool(url_app: str, pasta_de_chaves: Path) -> AsyncIterator[Pool]:
    env = {**ENV, "DATABASE_URL": url_app, "CHAVES_DIR": str(pasta_de_chaves)}
    async with criar_pool(ler_config(env)) as pool:
        yield pool


@pytest.fixture
async def ana(con: Con) -> UUID:
    id_: UUID = await con.fetchval("insert into users (email) values ($1) returning id", EMAIL)
    return id_


@pytest.fixture
async def token_ana(pool: Pool, ana: UUID) -> str:
    return await criar_sessao(pool, ana)


@pytest.fixture
def sessao_ana(token_ana: str) -> dict[str, str]:
    return {"cookie": f"outro=1; criarce_sessao={token_ana}"}


@pytest.fixture
async def bearer_ana(cliente: httpx.AsyncClient, sessao_ana: dict[str, str]) -> dict[str, str]:
    r = await cliente.post("/auth/token", headers={"origin": ORIGEM, **sessao_ana})
    return {"authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(autouse=True)
def log_sem_segredos(caplog: pytest.LogCaptureFixture) -> Iterator[None]:
    caplog.set_level(logging.DEBUG, logger="criarce")
    yield
    saida = "\n".join(caplog.handler.format(r) for r in caplog.get_records("call"))
    for segredo in (EMAIL, SENHA, CODE, TOKEN_GOOGLE, ENV["GOOGLE_CLIENT_SECRET"], ENV["RESEND_API_KEY"], SEGREDO):
        assert segredo not in saida


def registros(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.name == "criarce"]


def cookie_de(resposta: httpx.Response, nome: str) -> str | None:
    return next((c for c in resposta.headers.get_list("set-cookie") if c.startswith(f"{nome}=")), None)


def valor_de(cookie: str | None) -> str:
    assert cookie
    return cookie.partition("=")[2].partition(";")[0]
