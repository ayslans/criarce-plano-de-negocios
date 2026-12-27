import asyncio
import json
import os
import re
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import AsyncExitStack, asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

import asyncpg
import httpx
import pytest
from fastapi import FastAPI
from pydantic import BaseModel

from criarce.app import criar_app
from criarce.banco import Pool, conexao, criar_pool
from criarce.config import ler_config
from criarce.equipes.nome import selar_nome
from criarce.equipes.passagem import devolver_originais, levar_documentos
from criarce.login.bearer import emitir_token
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso, criar_sessao
from criarce.operacao.migrar import migrar
from criarce.operacao.preparar import preparar_chaves, preparar_login_do_app
from criarce.planos.repositorio import Base, RepositorioPlanos
from criarce.planos.schema import Plano
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta_da_equipe, abrir_conta_pessoal, travar_pessoas
from criarce.seguranca.envelope import selar_json

RAIZ = Path(__file__).parents[2]
PADRAO = "postgres://criarce:criarce@127.0.0.1:55432/criarce_test"
ORIGEM = "http://localhost:3000"
SEGREDO = "s" * 32
ENV = {
    "GOOGLE_CLIENT_ID": "cliente-ficticio.apps.googleusercontent.com",
    "GOOGLE_CLIENT_SECRET": "segredo-ficticio",
    "GOOGLE_REDIRECT_URI": f"{ORIGEM}/auth/google/callback",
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


# Sem informar a base, os auxiliares usam a versão que está gravada, como uma aba recém-aberta. `None` é não enviá-la.
ATUAL: Any = object()


class Cliente:
    """Pede como a interface: Bearer, origem do app e uma chave nova por gravação."""

    def __init__(self, http: httpx.AsyncClient, token: str | None = None, origem: str = ORIGEM) -> None:
        self.http = http
        self.headers = {"origin": origem, **({"authorization": f"Bearer {token}"} if token else {})}

    async def gravar(
        self, metodo: str, url: str, corpo: Any, chave: str | None = "", extras: dict[str, str] | None = None
    ) -> httpx.Response:
        # Com escapes, como o navegador manda um surrogate solto.
        conteudo = corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode()
        chaves = {} if chave is None else {"idempotency-key": chave or uuid.uuid4().hex}
        return await self.http.request(
            metodo, url, content=conteudo, headers={**self.headers, **chaves, **(extras or {})}
        )

    async def criar(self, corpo: Any, chave: str | None = "") -> httpx.Response:
        return await self.gravar("POST", "/api/plans", corpo, chave)

    async def salvar(
        self,
        plano_id: str,
        secao: str,
        corpo: Any,
        chave: str | None = "",
        *,
        base: str | None = ATUAL,
        pendentes: str | None = None,
    ) -> httpx.Response:
        if base is ATUAL:
            base = (await self.abrir(plano_id)).headers.get("plano-versao")
        extras = {n: v for n, v in (("plano-base", base), ("plano-pendentes", pendentes)) if v is not None}
        return await self.gravar("PATCH", f"/api/plans/{plano_id}/sections/{secao}", corpo, chave, extras)

    async def abrir(self, plano_id: str) -> httpx.Response:
        return await self.http.get(f"/api/plans/{plano_id}", headers=self.headers)

    async def listar(self) -> httpx.Response:
        return await self.http.get("/api/plans", headers=self.headers)


# O app que atende este cliente, para olhar ou trocar o pool dele.
def app_de(cliente: Cliente) -> FastAPI:
    transporte = cliente.http._transport
    assert isinstance(transporte, httpx.ASGITransport)
    app: Any = transporte.app
    assert isinstance(app, FastAPI)
    return app


type Subir = Callable[..., Awaitable[httpx.AsyncClient]]
type Entrar = Callable[[str], Awaitable[tuple[Cliente, Acesso, str]]]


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


def token_enviado(externo: Externo) -> str:
    achado = re.search(rf"^{ORIGEM}/convite#([\w-]{{43}})$", externo.email["text"], re.MULTILINE)
    assert achado
    return achado[1]


@pytest.fixture
def externo() -> Externo:
    return Externo()


# Nenhum teste fala com a rede: do cliente do app, só o tempo limite é mantido.
async def simular_externos(pilha: AsyncExitStack[bool | None], app: FastAPI, externo: Externo) -> None:
    app.state.http = await pilha.enter_async_context(
        httpx.AsyncClient(transport=httpx.MockTransport(externo), timeout=app.state.http.timeout)
    )


@pytest.fixture
async def subir(url_app: str, chaves: Chaves, pasta_de_chaves: Path, externo: Externo) -> AsyncIterator[Subir]:
    async with AsyncExitStack() as pilha:

        async def _subir(**env: str) -> httpx.AsyncClient:
            app = criar_app(ler_config({**ENV, "DATABASE_URL": url_app, "CHAVES_DIR": str(pasta_de_chaves), **env}))
            await pilha.enter_async_context(app.router.lifespan_context(app))
            await simular_externos(pilha, app, externo)
            transporte = httpx.ASGITransport(app=app)
            return await pilha.enter_async_context(httpx.AsyncClient(transport=transporte, base_url="http://localhost"))

        yield _subir


@pytest.fixture
async def entrar(subir: Subir, pool: Pool, con: Con) -> Entrar:
    http = await subir()

    async def _entrar(email: str) -> tuple[Cliente, Acesso, str]:
        usuario = await con.fetchval(
            # Só quem confirmou o e-mail abre sessão.
            "insert into users (email, email_verified) values ($1, true)"
            " on conflict (email) do update set email = $1 returning id",
            email,
        )
        sessao = await criar_sessao(pool, usuario)
        acesso = Acesso(usuario, hash_token(sessao))
        return Cliente(http, emitir_token(acesso, SEGREDO, datetime.now(UTC))), acesso, sessao

    return _entrar


# Uma equipe gravada direto no banco, como a criação e o aceite do convite vão deixá-la.
async def formar_equipe(
    con: Con,
    pool: Pool,
    chaves: Chaves,
    *pessoas: uuid.UUID,
    startup: str = "Maré Clara",
    trilha: str | None = "tracao",
) -> uuid.UUID:
    equipe_id = uuid.uuid4()
    await con.execute(
        "insert into equipes (id, nome_envelope) values ($1, $2)", equipe_id, selar_nome(chaves, equipe_id, startup)
    )
    conta = await abrir_conta_da_equipe(pool, chaves, equipe_id, None)
    await con.execute(
        "insert into entities.jornadas (account_hash, pii_envelope) values ($1, $2)",
        conta.account_hash,
        selar_json({"cidade": "Fortaleza", "trilha": trilha}, conta.dek, f"{conta.account_hash}|jornada"),
    )
    for n, pessoa in enumerate(pessoas):
        await participar(con, equipe_id, pessoa, "integrante" if n else "representante")
    return equipe_id


async def participar(con: Con, equipe_id: uuid.UUID, usuario_id: uuid.UUID, papel: str = "integrante") -> None:
    await con.execute(
        "insert into users (id, email) values ($1, $2) on conflict do nothing", usuario_id, f"{usuario_id}@exemplo.com"
    )
    await con.execute(
        "insert into equipe_pessoas (equipe_id, usuario_id, papel) values ($1, $2, $3)", equipe_id, usuario_id, papel
    )


async def sair_da_equipe(con: Con, usuario_id: uuid.UUID) -> None:
    await con.execute(
        "update equipe_pessoas set saida_em = now() where usuario_id = $1 and saida_em is null", usuario_id
    )


# Entrada e saída completas, com os documentos e as travas, como o aceite do convite e as rotas da equipe as farão.
async def entrar_na_equipe(pool: Pool, chaves: Chaves, equipe_id: uuid.UUID, acesso: Acesso) -> int:
    pessoal = await abrir_conta_pessoal(pool, chaves, acesso)
    equipe = await abrir_conta_da_equipe(pool, chaves, equipe_id, acesso)
    async with conexao(pool) as con, con.transaction():
        await con.execute("select from equipes where id = $1 for update", equipe_id)
        await travar_pessoas(con, [acesso.usuario_id])
        participacao_id = await con.fetchval(
            "insert into equipe_pessoas (equipe_id, usuario_id, papel) values ($1, $2, 'integrante') returning id",
            equipe_id,
            acesso.usuario_id,
        )
        return await levar_documentos(con, chaves, pessoal, equipe, participacao_id)


async def deixar_a_equipe(pool: Pool, chaves: Chaves, acesso: Acesso) -> int:
    pessoal = await abrir_conta_pessoal(pool, chaves, acesso)
    async with conexao(pool) as con, con.transaction():
        await travar_pessoas(con, [acesso.usuario_id])
        participacao_id = await con.fetchval(
            "update equipe_pessoas set saida_em = now() where usuario_id = $1 and saida_em is null returning id",
            acesso.usuario_id,
        )
        return await devolver_originais(con, pessoal, participacao_id)


class SemVersao(RepositorioPlanos):
    """As respostas só com o plano, para os testes que comparam conteúdo."""

    async def obter(self, plano_id: str) -> Plano | None:  # type: ignore[override]
        lido = await super().obter(plano_id)
        return lido.plano if lido else None

    async def criar(self, nome: str, chave: str | None = None) -> Plano:  # type: ignore[override]
        return (await super().criar(nome, chave)).plano

    async def salvar_secao(  # type: ignore[override]
        self, plano_id: str, secao: str, dados: object, chave: str | None = None, base: Base | None = ATUAL
    ) -> Plano:
        if base is ATUAL:
            lido = await super().obter(plano_id)
            base = Base(lido.entity_id, lido.versao) if lido else None
        return (await super().salvar_secao(plano_id, secao, dados, chave, base)).plano

    async def base(self, plano_id: str) -> Base:
        lido = await super().obter(plano_id)
        assert lido
        return Base(lido.entity_id, lido.versao)


# Até que `quantas` conexões deste banco estejam à espera de uma trava consultiva.
async def esperar_travas(con: Con, quantas: int = 1) -> None:
    async with asyncio.timeout(10):
        while quantas > await con.fetchval(
            "select count(*) from pg_locks where locktype = 'advisory' and not granted"
            " and database = (select oid from pg_database where datname = current_database())"
        ):
            await asyncio.sleep(0.02)


# Até que `quantas` conexões do app esperem uma trava, de linha ou consultiva. Pelo pool, e não por uma transação do
# teste: dentro dela, `pg_stat_activity` fica parada na primeira leitura.
async def esperar_fila(pool: Pool, quantas: int = 1) -> None:
    async with asyncio.timeout(10):
        while quantas > await pool.fetchval(
            "select count(*) from pg_stat_activity"
            " where datname = current_database() and usename = 'criarce_app' and wait_event_type = 'Lock'"
        ):
            await asyncio.sleep(0.02)


# Os pedidos chegam nesta ordem à trava que `travar` segura, e só seguem quando todos já esperam.
async def em_fila(con: Con, pool: Pool, travar: Callable[[], Awaitable[Any]], *pedidos: Awaitable[Any]) -> list[Any]:
    tarefas = []
    async with con.transaction():
        await travar()
        for n, pedido in enumerate(pedidos, 1):
            tarefas.append(asyncio.ensure_future(pedido))
            await esperar_fila(pool, n)
    return await asyncio.wait_for(asyncio.gather(*tarefas), 20)


# Muda a participação no meio do pedido: ele já abriu a conta e espera a trava, que outra conexão segura.
async def mudar_durante[T](con: Con, pessoa: uuid.UUID, pedido: Awaitable[T], mudar: Callable[[], Awaitable[Any]]) -> T:
    async with con.transaction():
        await travar_pessoas(con, [pessoa])
        tarefa = asyncio.ensure_future(pedido)
        await esperar_travas(con)
        await mudar()
        assert not tarefa.done()
    return await asyncio.wait_for(tarefa, 10)


# As linhas de uma tabela, da mais antiga para a mais nova, vistas pelo superusuário.
async def tabela(con: Con, nome: str) -> list[dict[str, Any]]:
    linhas = await con.fetch(f"select * from {nome} order by created_at")
    jsons = ("payload_delta", "metadata", "response_body", "payload", "payload_jsonb")
    return [{k: json.loads(v) if k in jsons and v else v for k, v in linha.items()} for linha in linhas]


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
