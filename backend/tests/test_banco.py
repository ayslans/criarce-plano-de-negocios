"""`cliente.test.ts`, `url-teste.test.ts` e `health.test.ts` portados, com as transações por papel e os erros."""

import asyncio
import logging
import socket
from pathlib import Path

import asyncpg
import httpx
import pytest
from conftest import validar_url_teste
from fastapi import FastAPI

from criarce.app import criar_app
from criarce.banco import _fechada, com_conta, com_provisionamento, conexao, criar_pool, destino, url_do_app
from criarce.config import Config, ler_config
from criarce.erros import BancoIndisponivel, ChaveMestraError, ContaInativaError, ErroOperacional, sem_mensagem
from criarce.operacao.preparar import preparar_login_do_app

SENHA = "ab" * 32
A, B = "a" * 64, "b" * 64


def config(url: str, pasta: Path) -> Config:
    return ler_config({"AUTH_DESATIVADA": "1", "DATABASE_URL": url, "CHAVES_DIR": str(pasta)})


def como_app(url: str) -> str:
    return url.replace("criarce:criarce@", "criarce_app@")


# urlDoApp


def test_preenche_a_senha_de_criarce_app_a_partir_do_arquivo(tmp_path: Path) -> None:
    (tmp_path / "senha-app").write_text(SENHA)
    assert url_do_app("postgres://criarce_app@h/db", tmp_path) == f"postgres://criarce_app:{SENHA}@h/db"
    assert url_do_app("postgres://criarce_app@h:5433/db?connect_timeout=1", tmp_path) == (
        f"postgres://criarce_app:{SENHA}@h:5433/db?connect_timeout=1"
    )


@pytest.mark.parametrize(
    "url",
    [
        "postgres://criarce_app:propria@h/db",
        "postgres://criarce@h/db",
        "postgres://criarce:x%40y@h:5433/db?connect_timeout=1",
    ],
)
def test_nao_muda_outra_url_nem_le_o_arquivo(url: str, tmp_path: Path) -> None:
    assert url_do_app(url, tmp_path) == url


def test_sem_o_arquivo_lanca_citando_o_migrar_e_sem_expor_a_url(tmp_path: Path) -> None:
    with pytest.raises(ErroOperacional, match="npm run db:migrar.*criarce.operacao migrar") as erro:
        url_do_app("postgres://criarce_app@servidor-interno/db", tmp_path)
    assert "servidor-interno" not in str(erro.value) and "postgres:" not in str(erro.value)


def test_url_invalida_lanca_sem_citar_o_valor(tmp_path: Path) -> None:
    with pytest.raises(ErroOperacional, match="^DATABASE_URL não é uma URL válida$"):
        url_do_app("postgres://u:sigilosa#1@h/db", tmp_path)


# criarDb


async def test_conecta_como_criarce_app_com_a_senha_do_arquivo(
    banco: str, con: "asyncpg.Connection[asyncpg.Record]", pasta_de_chaves: Path
) -> None:
    ajustes = config(como_app(banco), pasta_de_chaves)
    # A falta da senha não fica memorizada.
    with pytest.raises(ErroOperacional, match="criarce.operacao migrar"):
        await criar_pool(ajustes)
    await preparar_login_do_app(con, pasta_de_chaves)
    async with criar_pool(ajustes) as pool:
        assert pool.get_max_size() == 5
        linha = await pool.fetchrow("select current_user, current_setting('application_name') as app")
        assert linha and tuple(linha) == ("criarce_app", "criarce-api")


@pytest.mark.parametrize("segundos", ["3", "0"])
async def test_usa_a_url_de_outro_usuario_como_foi_dada(segundos: str, banco: str, pasta_de_chaves: Path) -> None:
    async with criar_pool(config(f"{banco}?connect_timeout={segundos}", pasta_de_chaves)) as pool:
        assert await pool.fetchval("select current_user") == "criarce"


async def test_encerrar_o_app_fecha_o_pool(banco: str, pasta_de_chaves: Path) -> None:
    app = criar_app(config(banco, pasta_de_chaves))
    async with app.router.lifespan_context(app):
        pool = app.state.pool
        assert await pool.fetchval("select 1") == 1
    assert pool.is_closing()


# Transações por papel, como o app as usa


async def test_cada_conta_so_enxerga_o_que_e_dela(
    banco: str, con: "asyncpg.Connection[asyncpg.Record]", pasta_de_chaves: Path
) -> None:
    await preparar_login_do_app(con, pasta_de_chaves)
    inserir = "insert into security.accounts (account_hash, external_subject_ref) values ($1, $1)"
    ler = "select account_hash from security.accounts"
    estado = "select current_user, current_setting('app.account_hash', true), current_setting('transaction_isolation')"
    async with criar_pool(config(como_app(banco), pasta_de_chaves)) as pool:
        for conta in (A, B):
            async with com_provisionamento(pool, conta) as tx:
                await tx.execute(inserir, conta)
        async with com_conta(pool, A) as tx:
            assert [linha[0] for linha in await tx.fetch(ler)] == [A]
            linha = await tx.fetchrow(estado)
            assert linha and tuple(linha) == ("app_agent_rw", A, "read committed")
        with pytest.raises(asyncpg.InsufficientPrivilegeError):
            async with com_conta(pool, A) as tx:
                await tx.execute(inserir, "c" * 64)
        # Fora da transação, a conexão volta sem papel nem conta.
        async with pool.acquire() as tx:
            linha = await tx.fetchrow(estado)
            assert linha and (linha[0], linha[1]) == ("criarce_app", "")
            with pytest.raises(asyncpg.InsufficientPrivilegeError):
                await tx.fetch(ler)


async def test_erro_dentro_da_transacao_desfaz_tudo(
    banco: str, con: "asyncpg.Connection[asyncpg.Record]", pasta_de_chaves: Path
) -> None:
    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(RuntimeError):
            async with com_provisionamento(pool, A) as tx:
                await tx.execute(
                    "insert into security.accounts (account_hash, external_subject_ref) values ($1, $1)", A
                )
                raise RuntimeError
    assert await con.fetchval("select count(*) from security.accounts") == 0


@pytest.mark.parametrize(
    "url",
    [
        "postgres://criarce:x@127.0.0.1:1/criarce_test",
        "postgres://criarce:x@localhost:1/criarce_test",
        "postgres://criarce:x@inexistente.invalid/criarce_test",
        "postgres://criarce:senha-errada@127.0.0.1:55432/criarce_test",
        "postgres://criarce:criarce@127.0.0.1:55432/nao_existe_test",
    ],
    ids=["recusada", "dois enderecos", "nome", "senha", "banco"],
)
async def test_falha_de_conexao_vira_banco_indisponivel(url: str, servidor: str, pasta_de_chaves: Path) -> None:
    url = url.replace("127.0.0.1:55432", servidor.rpartition("@")[2].partition("/")[0])
    async with criar_pool(config(url, pasta_de_chaves)) as pool:
        with pytest.raises(BancoIndisponivel):
            async with com_conta(pool, A):
                pass


async def test_conexao_derrubada_no_meio_vira_banco_indisponivel(
    banco: str, con: "asyncpg.Connection[asyncpg.Record]", pasta_de_chaves: Path
) -> None:
    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(BancoIndisponivel):
            async with com_conta(pool, A) as tx:
                await con.execute("select pg_terminate_backend($1)", tx.get_server_pid())
                await tx.fetch("select 1")


# A queda já percebida pelo asyncpg vira InterfaceError, sem código.


@pytest.mark.parametrize("papel", [True, False], ids=["com papel", "sem papel"])
@pytest.mark.parametrize("consulta", [False, True], ids=["ao sair", "na consulta seguinte"])
async def test_queda_ja_percebida_vira_banco_indisponivel(
    papel: bool, consulta: bool, banco: str, con: "asyncpg.Connection[asyncpg.Record]", pasta_de_chaves: Path
) -> None:
    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(BancoIndisponivel) as erro:
            async with com_conta(pool, A) if papel else conexao(pool) as tx:
                if not papel:
                    transacao = tx.transaction()
                    await transacao.start()
                await con.execute("select pg_terminate_backend($1)", tx.get_server_pid())
                async with asyncio.timeout(10):
                    while not _fechada(tx):
                        await asyncio.sleep(0.01)
                if consulta:
                    await tx.fetch("select 1")
                elif not papel:
                    await transacao.commit()
        assert isinstance(erro.value.__cause__, asyncpg.InterfaceError)


# O aviso de encerramento pode chegar antes do fim da conexão: a operação seguinte falha com o erro interno do asyncpg.
@pytest.mark.parametrize("metodo", ["fetch", "reset"], ids=["na consulta", "ao devolver"])
async def test_encerramento_ainda_nao_percebido_vira_banco_indisponivel(
    metodo: str, banco: str, pasta_de_chaves: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def falhar(*_: object, **__: object) -> None:
        raise asyncpg.InternalClientError("cannot switch to state 11; another operation (8) is in progress")

    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(BancoIndisponivel):
            async with conexao(pool) as tx:
                monkeypatch.setattr(asyncpg.Connection, metodo, falhar)
                if metodo == "fetch":
                    await tx.fetch("select 1")


async def test_codigo_da_classe_08_vira_banco_indisponivel(banco: str, pasta_de_chaves: Path) -> None:
    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(BancoIndisponivel):
            async with conexao(pool):
                raise asyncpg.ConnectionFailureError("falha")  # 08006


async def test_erro_de_uso_com_a_conexao_aberta_nao_vira_banco_indisponivel(banco: str, pasta_de_chaves: Path) -> None:
    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(asyncpg.InterfaceError):
            async with com_conta(pool, A) as tx:
                await tx.fetch("select $1::int")


async def test_erro_de_dominio_lancado_durante_o_tratamento_de_rede_passa_intacto(
    banco: str, pasta_de_chaves: Path
) -> None:
    async with criar_pool(config(banco, pasta_de_chaves)) as pool:
        with pytest.raises(ContaInativaError):
            async with com_conta(pool, A):
                try:
                    raise TimeoutError
                except TimeoutError:
                    raise ContaInativaError  # noqa: B904  o encadeamento implícito é o que se testa


@pytest.mark.parametrize("valor", ["SEGREDO", "-1", "nan", "inf"])
def test_connect_timeout_invalido_lanca_sem_repetir_o_valor(valor: str) -> None:
    with pytest.raises(ErroOperacional) as erro:
        destino(f"postgres://criarce@h/db?connect_timeout={valor}")
    assert str(erro.value) == "DATABASE_URL: connect_timeout precisa ser um número de segundos"
    assert erro.value.__context__ is None


# Como no cliente `postgres` do TypeScript: zero ou vazio desligam o limite.
@pytest.mark.parametrize(("valor", "segundos"), [("0", None), ("", None), ("3", 3.0)])
def test_connect_timeout_da_url_vira_o_tempo_de_conexao(valor: str, segundos: float | None) -> None:
    url = f"postgres://criarce@h/db?sslmode=disable&connect_timeout={valor}"
    assert destino(url) == ("postgres://criarce@h/db?sslmode=disable", segundos)


@pytest.mark.parametrize("corpo", [b'{"numero": "\xff"}', b"\xff\xfe\x00"])
async def test_corpo_com_utf8_invalido_responde_pedido_invalido(corpo: bytes, cliente: httpx.AsyncClient) -> None:
    r = await cliente.post("/teste", content=corpo, headers={"content-type": "application/json"})
    assert (r.status_code, r.json()) == (400, {"erro": "Pedido inválido."})


# validarUrlTeste

APP = "postgres://criarce:criarce@localhost:5432/criarce"


def test_recusa_banco_sem_sufixo_test() -> None:
    with pytest.raises(ValueError, match="_test"):
        validar_url_teste(APP, None)


def test_recusa_url_igual_a_database_url() -> None:
    with pytest.raises(ValueError, match="diferente de DATABASE_URL"):
        validar_url_teste(f"{APP}_test", f"{APP}_test")


def test_aceita_criarce_test() -> None:
    validar_url_teste(f"{APP}_test", APP)


# health.test.ts


async def test_health_responde_200_com_a_instancia_e_sem_cache(cliente: httpx.AsyncClient) -> None:
    r = await cliente.get("/api/health")
    assert r.status_code == 200
    assert r.headers["cache-control"] == "no-store"
    assert r.json() == {"ok": True, "instancia": socket.gethostname()}


# Tratadores de erro


async def test_validacao_nao_repete_o_valor(cliente: httpx.AsyncClient) -> None:
    r = await cliente.post("/teste", json={"numero": "SEGREDO"})
    assert r.status_code == 400 and "SEGREDO" not in r.text
    assert r.json() == {"erro": "Pedido inválido."}
    r = await cliente.post("/teste", content="{SEGREDO", headers={"content-type": "application/json"})
    assert r.status_code == 400 and "SEGREDO" not in r.text


@pytest.mark.parametrize(
    ("erro", "status", "mensagem"),
    [
        (BancoIndisponivel(), 503, "Banco de dados indisponível. Tente novamente em instantes."),
        (ContaInativaError(), 403, "Esta conta não está ativa."),
        (ChaveMestraError(), 500, "Não foi possível concluir a operação. Tente novamente em instantes."),
        (RuntimeError("SEGREDO"), 500, "Não foi possível concluir a operação. Tente novamente em instantes."),
    ],
    ids=["banco", "conta", "chave", "inesperado"],
)
async def test_erro_vira_resposta_sem_levar_a_mensagem_ao_log(
    app: FastAPI,
    cliente: httpx.AsyncClient,
    caplog: pytest.LogCaptureFixture,
    erro: Exception,
    status: int,
    mensagem: str,
) -> None:
    @app.get("/falha")
    async def falha() -> None:
        raise erro

    with caplog.at_level(logging.DEBUG, logger="criarce"):
        r = await cliente.get("/falha")
    assert (r.status_code, r.json()) == (status, {"erro": mensagem})
    assert "SEGREDO" not in caplog.text and "Traceback" not in caplog.text


async def test_rota_e_metodo_desconhecidos_respondem_em_portugues(cliente: httpx.AsyncClient) -> None:
    r = await cliente.get("/nada")
    assert (r.status_code, r.json()) == (404, {"erro": "Não encontrado."})
    r = await cliente.delete("/api/health")
    assert (r.status_code, r.json(), r.headers["allow"]) == (405, {"erro": "Método não permitido."}, "GET")


@pytest.mark.parametrize(("ambiente", "status"), [("producao", 404), ("", 200)])
async def test_documentacao_so_fora_de_producao(ambiente: str, status: int) -> None:
    env = {"DATABASE_URL": "postgres://criarce@h/db", "AMBIENTE": ambiente}
    if ambiente:
        env |= {
            "GOOGLE_CLIENT_ID": "x",
            "GOOGLE_CLIENT_SECRET": "x",
            "GOOGLE_REDIRECT_URI": "https://exemplo.com/auth/google/callback",
            "TOKEN_ENCRYPTION_KEY": "ab" * 32,
            "SESSION_SECRET": "s" * 32,
            "APP_FRONTEND_URL": "https://exemplo.com/planos",
        }
    else:
        env["AUTH_DESATIVADA"] = "1"
    transporte = httpx.ASGITransport(app=criar_app(ler_config(env)))
    async with httpx.AsyncClient(transport=transporte, base_url="http://teste") as http:
        for caminho in ("/docs", "/redoc", "/openapi.json"):
            assert (await http.get(caminho)).status_code == status


def test_sem_mensagem_so_leva_o_texto_de_erro_operacional() -> None:
    causa = asyncpg.UniqueViolationError("SEGREDO")
    envelope = RuntimeError("SEGREDO")
    envelope.__cause__ = causa
    assert sem_mensagem(envelope) == {"name": "UniqueViolationError", "code": "23505"}
    assert sem_mensagem(ErroOperacional("texto")) == {"name": "ErroOperacional", "message": "texto"}


def test_sem_mensagem_nao_desce_ate_o_cancelamento_por_baixo_do_prazo() -> None:
    prazo = TimeoutError()
    prazo.__cause__ = asyncio.CancelledError()
    envelope = BancoIndisponivel()
    envelope.__cause__ = prazo
    assert sem_mensagem(prazo) == sem_mensagem(envelope) == {"name": "TimeoutError"}
