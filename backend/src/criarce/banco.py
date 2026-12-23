"""Pool, transações por papel e tradução das falhas de conexão."""

from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager, contextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qsl, urlencode, urlsplit

import asyncpg
from asyncpg.pool import PoolConnectionProxy

from criarce.config import Config
from criarce.erros import BancoIndisponivel, ErroOperacional
from criarce.seguranca.chaves import ler_senha_do_app

_SEGUNDOS_PARA_CONECTAR = 10.0
# Credenciais, banco inexistente, servidor em partida ou parando e excesso de conexões; a classe 08 é de conexão.
_CODIGOS_DE_CONEXAO = ("28000", "28P01", "3D000", "57P01", "57P02", "57P03", "53300")


# A senha do login do app fica na pasta de chaves, e não na URL. Qualquer outra URL passa intacta.
def url_do_app(url: str, diretorio: str | Path) -> str:
    try:
        partes = urlsplit(url)
        partes.port  # noqa: B018  porta inválida só lança na leitura
    except ValueError:
        # O erro original citaria parte da URL, talvez da senha.
        raise ErroOperacional("DATABASE_URL não é uma URL válida") from None
    if partes.username != "criarce_app" or partes.password:
        return url
    senha = ler_senha_do_app(diretorio)
    if not senha:
        raise ErroOperacional(
            "Falta a senha do login criarce_app. Rode `python -m criarce.operacao migrar` "
            "e confira a pasta indicada em CHAVES_DIR."
        )
    return partes._replace(netloc=f"criarce_app:{senha}@{partes.netloc.rpartition('@')[2]}").geturl()


# O asyncpg mandaria `connect_timeout` da URL ao servidor como ajuste desconhecido: vira o tempo de conexão.
def destino(url: str) -> tuple[str, float]:
    partes = urlsplit(url)
    consulta = dict(parse_qsl(partes.query))
    if "connect_timeout" not in consulta:
        return url, _SEGUNDOS_PARA_CONECTAR
    segundos = float(consulta.pop("connect_timeout"))
    return partes._replace(query=urlencode(consulta)).geturl(), segundos


# Sem conexões no início: elas abrem na primeira consulta, e a saúde responde mesmo com o banco fora.
def criar_pool(config: Config) -> "asyncpg.Pool[asyncpg.Record]":
    url, segundos = destino(url_do_app(config.database_url, config.chaves_dir))
    return asyncpg.create_pool(
        url, min_size=0, max_size=5, timeout=segundos, server_settings={"application_name": "criarce-api"}
    )


def _falha_de_conexao(erro: BaseException | None) -> bool:
    for _ in range(5):
        if erro is None:
            return False
        # Erro de rede não traz nome de arquivo; erro de disco traz.
        if isinstance(erro, OSError) and erro.filename is None:
            return True
        codigo = getattr(erro, "sqlstate", None) or ""
        if codigo.startswith("08") or codigo in _CODIGOS_DE_CONEXAO:
            return True
        erro = erro.__cause__ or erro.__context__
    return False


@contextmanager
def traduzir_conexao() -> Iterator[None]:
    try:
        yield
    except Exception as erro:
        if _falha_de_conexao(erro):
            raise BancoIndisponivel from erro
        raise


# Papel e conta são locais à transação: a conexão volta limpa ao pool.
# READ COMMITTED é explícito porque quem espera um claim precisa enxergar a linha que o vencedor confirmou.
# Use só a conexão recebida: pedir outra aqui dentro pode travar o pool.
@asynccontextmanager
async def _com_papel(
    pool: "asyncpg.Pool[asyncpg.Record]",
    papel: Literal["app_agent_rw", "app_provisioning_rw"],
    account_hash: str,
) -> "AsyncIterator[PoolConnectionProxy[asyncpg.Record]]":
    with traduzir_conexao():
        async with pool.acquire() as con, con.transaction(isolation="read_committed"):
            await con.execute(f"set local role {papel}")
            await con.execute("select set_config('app.account_hash', $1, true)", account_hash)
            yield con


@asynccontextmanager
async def com_conta(
    pool: "asyncpg.Pool[asyncpg.Record]", account_hash: str
) -> "AsyncIterator[PoolConnectionProxy[asyncpg.Record]]":
    async with _com_papel(pool, "app_agent_rw", account_hash) as con:
        yield con


@asynccontextmanager
async def com_provisionamento(
    pool: "asyncpg.Pool[asyncpg.Record]", account_hash: str
) -> "AsyncIterator[PoolConnectionProxy[asyncpg.Record]]":
    async with _com_papel(pool, "app_provisioning_rw", account_hash) as con:
        yield con
