"""Pool, transações por papel e tradução das falhas de conexão."""

import math
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import SplitResult, parse_qsl, urlencode, urlsplit
from uuid import UUID

import asyncpg
from asyncpg.pool import PoolConnectionProxy

from criarce.config import Config
from criarce.erros import BancoIndisponivel, ErroOperacional
from criarce.seguranca.chaves import ler_senha_do_app

type Pool = asyncpg.Pool[asyncpg.Record]
type Conexao = PoolConnectionProxy[asyncpg.Record]

_SEGUNDOS_PARA_CONECTAR = 10.0
# Credenciais, banco inexistente, servidor em partida ou parando e excesso de conexões; a classe 08 é de conexão.
_CODIGOS_DE_CONEXAO = ("28000", "28P01", "3D000", "57P01", "57P02", "57P03", "53300")


def _partes_da_url(url: str) -> SplitResult:
    try:
        partes = urlsplit(url)
        partes.port  # noqa: B018  porta inválida só lança na leitura
        valida = partes.scheme in ("postgres", "postgresql")
    except ValueError:
        valida = False
    if not valida:
        # Fora do `except`: o erro original citaria parte da URL, talvez da senha.
        raise ErroOperacional("DATABASE_URL não é uma URL válida")
    return partes


# A senha do login do app fica na pasta de chaves, e não na URL. Qualquer outra URL passa intacta.
def url_do_app(url: str, diretorio: str | Path) -> str:
    partes = _partes_da_url(url)
    if partes.username != "criarce_app" or partes.password:
        return url
    senha = ler_senha_do_app(diretorio)
    if not senha:
        raise ErroOperacional(
            "Falta a senha do login criarce_app. Rode `npm run db:migrar` (nos containers, "
            "`python -m criarce.operacao migrar`) e confira a pasta indicada em CHAVES_DIR."
        )
    return partes._replace(netloc=f"criarce_app:{senha}@{partes.netloc.rpartition('@')[2]}").geturl()


# O asyncpg mandaria `connect_timeout` da URL ao servidor como ajuste desconhecido: vira o tempo de conexão.
# Como no cliente `postgres` do TypeScript, zero ou vazio desligam o limite.
def destino(url: str) -> tuple[str, float | None]:
    partes = _partes_da_url(url)
    consulta = dict(parse_qsl(partes.query, keep_blank_values=True))
    if "connect_timeout" not in consulta:
        return url, _SEGUNDOS_PARA_CONECTAR
    try:
        segundos = float(consulta.pop("connect_timeout") or 0)
    except ValueError:
        segundos = math.nan
    if not 0 <= segundos < math.inf:
        raise ErroOperacional("DATABASE_URL: connect_timeout precisa ser um número de segundos")
    return partes._replace(query=urlencode(consulta)).geturl(), segundos or None


def criar_pool(config: Config) -> "asyncpg.Pool[asyncpg.Record]":
    return abrir_pool(url_do_app(config.database_url, config.chaves_dir))


# Sem conexões no início: elas abrem na primeira consulta, e a saúde responde mesmo com o banco fora.
def abrir_pool(url: str) -> "asyncpg.Pool[asyncpg.Record]":
    dsn, segundos = destino(url)
    return asyncpg.create_pool(
        dsn,
        min_size=0,
        max_size=5,
        timeout=segundos,  # type: ignore[arg-type]  # `None` é sem limite; os stubs não dizem
        server_settings={"application_name": "criarce-api"},
    )


def _falha_de_conexao(erro: BaseException | None) -> bool:
    for _ in range(5):
        if erro is None:
            return False
        # Erro de rede não traz nome de arquivo; erro de disco traz.
        if isinstance(erro, OSError) and erro.filename is None:
            return True
        # O aviso de encerramento chegou com a conexão parada: o asyncpg perde o código e só acusa estado inesperado.
        # As subclasses são outros erros, como o de formato.
        if type(erro) is asyncpg.InternalClientError:
            return True
        codigo = getattr(erro, "sqlstate", None) or ""
        if codigo.startswith("08") or codigo in _CODIGOS_DE_CONEXAO:
            return True
        # Só a causa declarada, como no TypeScript: o contexto esconderia o erro de domínio lançado num `except`.
        erro = erro.__cause__
    return False


def _fechada(con: "PoolConnectionProxy[asyncpg.Record]") -> bool:
    try:
        return con.is_closed()
    except asyncpg.InterfaceError:
        # Antes da devolução, o pool só solta a conexão que caiu.
        return True


# Toda consulta passa por aqui: empresta a conexão e traduz a falha dela em `BancoIndisponivel`.
@asynccontextmanager
async def conexao(pool: "asyncpg.Pool[asyncpg.Record]") -> "AsyncIterator[PoolConnectionProxy[asyncpg.Record]]":
    try:
        async with pool.acquire() as con:
            try:
                yield con
            except asyncpg.InterfaceError as erro:
                # Também indica erro de uso: só a conexão fechada é banco indisponível.
                if _fechada(con):
                    raise BancoIndisponivel from erro
                raise
    except Exception as erro:
        if _falha_de_conexao(erro):
            raise BancoIndisponivel from erro
        raise


# Na transação já aberta por quem chama: o papel e a conta valem até `voltar_ao_app` ou o fim dela.
async def assumir_conta(con: Conexao, papel: Literal["app_agent_rw", "app_provisioning_rw"], account_hash: str) -> None:
    await con.execute(f"set local role {papel}")
    await con.execute("select set_config('app.account_hash', $1, true)", account_hash)


async def assumir_mentor(con: Conexao, mentor_id: UUID, account_hash: str) -> None:
    """Só leitura: da conta da equipe, o que as políticas do banco abrem a quem tem o vínculo ativo."""
    await con.execute("set local role app_mentor_ro")
    await con.execute(
        "select set_config('app.account_hash', $1, true), set_config('app.mentor_id', $2, true)",
        account_hash,
        str(mentor_id),
    )


async def assumir_fila(con: Conexao) -> None:
    """Só os eventos a enviar, de todas as contas: o papel não alcança nenhuma outra tabela."""
    await con.execute("set local role app_outbox_worker")


async def voltar_ao_app(con: Conexao) -> None:
    await con.execute("set local role none")
    await con.execute("select set_config('app.account_hash', '', true), set_config('app.mentor_id', '', true)")


# Papel e conta são locais à transação: a conexão volta limpa ao pool.
# READ COMMITTED é explícito porque quem espera um claim precisa enxergar a linha que o vencedor confirmou.
# Use só a conexão recebida: pedir outra aqui dentro pode travar o pool.
@asynccontextmanager
async def _com_papel(
    pool: "asyncpg.Pool[asyncpg.Record]",
    papel: Literal["app_agent_rw", "app_provisioning_rw"],
    account_hash: str,
) -> "AsyncIterator[PoolConnectionProxy[asyncpg.Record]]":
    async with conexao(pool) as con, con.transaction(isolation="read_committed"):
        await assumir_conta(con, papel, account_hash)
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
