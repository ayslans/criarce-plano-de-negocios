"""Comando `migrar` e `preparar.test.ts` portado."""

import asyncio
import json
import shutil
import traceback
from pathlib import Path

import asyncpg
import pytest
from conftest import banco_novo
from test_isolamento import A, id_de, inserir_conta, inserir_entidade, inserir_jornada, inserir_versao

from criarce.erros import ChaveMestraError, ErroOperacional
from criarce.operacao.__main__ import main
from criarce.operacao.migrar import MIGRACOES, migrar
from criarce.operacao.preparar import preparar_chaves, preparar_login_do_app
from criarce.seguranca.chaves import criar_segredo, derivar_chaves, impressao_da_chave

Conexao = "asyncpg.Connection[asyncpg.Record]"


def test_todo_sql_esta_no_registro_e_na_ordem() -> None:
    entradas = json.loads((MIGRACOES / "meta" / "_journal.json").read_text(encoding="utf-8"))["entries"]
    assert [e["tag"] for e in entradas] == sorted(sql.stem for sql in MIGRACOES.glob("*.sql"))
    datas = [e["when"] for e in entradas]
    assert datas == sorted(set(datas))


async def test_migrar_banco_vazio_e_repetir(banco_vazio: str, pasta_de_chaves: Path) -> None:
    assert await migrar(banco_vazio) == 21
    assert sorted(a.name for a in pasta_de_chaves.iterdir()) == ["mestra", "senha-app"]
    assert await migrar(banco_vazio) == 0


async def test_migracoes_simultaneas_aplicam_uma_vez(banco_vazio: str) -> None:
    assert sorted(await asyncio.gather(migrar(banco_vazio), migrar(banco_vazio))) == [0, 21]


# Um banco parado em uma versão anterior, com só as primeiras migrações.
async def migrar_as_primeiras(quantas: int, url: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    antigas = tmp_path / "migracoes"
    shutil.copytree(MIGRACOES, antigas)
    registro = antigas / "meta" / "_journal.json"
    dados = json.loads(registro.read_text(encoding="utf-8"))
    registro.write_text(json.dumps({**dados, "entries": dados["entries"][:quantas]}), encoding="utf-8")
    with monkeypatch.context() as m:
        m.setattr("criarce.operacao.migrar.MIGRACOES", antigas)
        assert await migrar(url) == quantas


async def test_banco_com_contas_do_google_perde_os_tokens_e_mantem_o_vinculo(
    banco_vazio: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    await migrar_as_primeiras(9, banco_vazio, tmp_path, monkeypatch)
    con = await asyncpg.connect(banco_vazio)
    try:
        await con.execute(
            "with u as (insert into users (email, email_verified) values ('ana@exemplo.com', true) returning id)"
            " insert into oauth_accounts (user_id, provider, provider_account_id, access_token_encrypted, scope)"
            " select id, 'google', 'sub-1', 'cifrado', 'openid' from u"
        )
        assert await migrar(banco_vazio) == 12
        (conta,) = await con.fetch("select * from oauth_accounts")
        assert conta["provider_account_id"] == "sub-1"
        assert set(conta.keys()) == {
            "id",
            "user_id",
            "provider",
            "provider_account_id",
            "created_at",
            "updated_at",
        }
    finally:
        await con.close()


async def test_banco_com_conta_e_plano_recebe_a_jornada_sem_perder_linhas(
    banco_vazio: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    await migrar_as_primeiras(11, banco_vazio, tmp_path, monkeypatch)
    con = await asyncpg.connect(banco_vazio)
    try:
        for comando in (inserir_conta(A), inserir_entidade(A, 1), inserir_versao(A, id_de(A, 1))):
            await con.execute(comando)
        tabelas = ("security.accounts", "entities.entity_registry", "entities.entity_versions")
        antes = [await con.fetch(f"select * from {t}") for t in tabelas]
        assert await migrar(banco_vazio) == 10
        assert [await con.fetch(f"select * from {t}") for t in tabelas] == antes and all(antes)
        assert await con.fetch("select * from entities.jornadas") == []
    finally:
        await con.close()


async def test_contas_existentes_viram_startup(
    banco_vazio: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    await migrar_as_primeiras(12, banco_vazio, tmp_path, monkeypatch)
    con = await asyncpg.connect(banco_vazio)
    try:
        await con.execute("insert into users (email) values ('ana@exemplo.com')")
        assert await migrar(banco_vazio) == 9
        conta = await con.fetchrow("select tipo, acesso_encerrado_em from users")
        assert conta and tuple(conta) == ("startup", None)
        with pytest.raises(asyncpg.CheckViolationError):
            await con.execute("update users set tipo = 'outro'")
    finally:
        await con.close()


async def test_banco_com_convite_e_jornada_recebe_as_equipes_sem_mudar_linhas(
    banco_vazio: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    await migrar_as_primeiras(14, banco_vazio, tmp_path, monkeypatch)
    con = await asyncpg.connect(banco_vazio)
    try:
        for comando in (inserir_conta(A), inserir_jornada(A), inserir_entidade(A, 1)):
            await con.execute(comando)
        await con.execute("insert into users (email) values ('rafael@exemplo.com')")
        await con.execute(
            "insert into convites (email, tipo, token_hash, criado_por, expira_em)"
            " select 'helena@exemplo.com', 'mentor', 'h1', id, now() from users"
        )
        tabelas = ("users", "convites", "security.accounts", "entities.jornadas", "entities.entity_registry")
        antes = [[dict(linha) for linha in await con.fetch(f"select * from {t}")] for t in tabelas]
        assert await migrar(banco_vazio) == 7
        antes[1][0]["equipe_id"] = None
        assert [[dict(linha) for linha in await con.fetch(f"select * from {t}")] for t in tabelas] == antes
    finally:
        await con.close()


async def test_migracao_que_falha_nao_deixa_nada(banco_vazio: str) -> None:
    con = await asyncpg.connect(banco_vazio)
    try:
        # A tabela já existe: a primeira migração falha.
        await con.execute("create table planos (id text)")
        with pytest.raises(asyncpg.DuplicateTableError):
            await migrar(banco_vazio)
        assert await con.fetchval("select to_regclass('plano_secoes')") is None
        assert await con.fetchval("select to_regclass('drizzle.__drizzle_migrations')") is None
    finally:
        await con.close()


def test_comando_sai_com_1_e_so_mostra_mensagem_segura(
    servidor: str,
    senha_preservada: None,
    pasta_de_chaves: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def rodar() -> tuple[int, str]:
        return main(["migrar"]), capsys.readouterr().err

    monkeypatch.delenv("DATABASE_URL", raising=False)
    codigo, erro = rodar()
    assert codigo == 1 and "DATABASE_URL não definida" in erro
    monkeypatch.setenv("DATABASE_URL", "postgres://u:sigilosa@127.0.0.1:1/x")
    codigo, erro = rodar()
    assert codigo == 1 and erro.startswith("Preparo interrompido: ") and "sigilosa" not in erro

    async def chave_perdida() -> tuple[int, str]:
        async with banco_novo(servidor) as url:
            monkeypatch.setenv("DATABASE_URL", url)
            assert (await asyncio.to_thread(rodar))[0] == 0
            (pasta_de_chaves / "mestra").unlink()
            return await asyncio.to_thread(rodar)

    codigo, erro = asyncio.run(chave_perdida())
    assert codigo == 1 and "Restaure o arquivo do backup" in erro
    assert main([]) == 2


@pytest.mark.parametrize(
    "url",
    ["postgres://u:sigilosa#1@h/db", "postgres://[sigilosa/db", "sigilosa", "https://u:sigilosa@h/db"],
)
def test_comando_com_url_invalida_diz_o_que_corrigir(
    url: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("DATABASE_URL", url)
    assert main(["migrar"]) == 1
    assert capsys.readouterr().err == "Preparo interrompido: DATABASE_URL não é uma URL válida\n"


# prepararChaves


async def impressoes(con: Conexao) -> list[str]:
    return [linha[0] for linha in await con.fetch("select impressao from security.chave_mestra")]


@pytest.fixture
async def limpo(con: Conexao) -> Conexao:
    await con.execute("delete from security.chave_mestra")
    return con


async def test_com_banco_e_pasta_vazios_cria_a_chave_e_a_impressao_e_repetir_nao_muda_nada(
    limpo: Conexao, tmp_path: Path
) -> None:
    pasta = tmp_path / "p"
    chaves = await preparar_chaves(limpo, pasta)
    arquivo = (pasta / "mestra").read_text()
    assert chaves == derivar_chaves(bytes.fromhex(arquivo))
    assert [a.name for a in pasta.iterdir()] == ["mestra"]
    assert await impressoes(limpo) == [impressao_da_chave(chaves)]
    assert await preparar_chaves(limpo, pasta) == chaves
    assert (pasta / "mestra").read_text() == arquivo
    assert await impressoes(limpo) == [impressao_da_chave(chaves)]


async def test_aproveita_a_chave_que_ficou_no_disco_antes_de_a_impressao_ser_gravada(
    limpo: Conexao, tmp_path: Path
) -> None:
    mestra = criar_segredo(tmp_path, "mestra")
    assert await preparar_chaves(limpo, tmp_path) == derivar_chaves(bytes.fromhex(mestra))


async def test_com_a_impressao_no_banco_e_sem_o_arquivo_lanca_e_nao_cria_nada(limpo: Conexao, tmp_path: Path) -> None:
    pasta = tmp_path / "p"
    await preparar_chaves(limpo, pasta)
    (pasta / "mestra").unlink()
    pasta.rmdir()
    # Quem lê isto acabou de rodar o migrar: repetir não resolve.
    with pytest.raises(ChaveMestraError, match="`mestra`.*Restaure o arquivo do backup.*CHAVES_DIR") as erro:
        await preparar_chaves(limpo, pasta)
    assert "Rode" not in str(erro.value) and not pasta.exists()


async def test_com_a_chave_de_outro_banco_lanca_e_nao_altera_arquivo_nem_impressao(
    limpo: Conexao, tmp_path: Path
) -> None:
    antes = [impressao_da_chave(await preparar_chaves(limpo, tmp_path))]
    outra = "ab" * 32
    (tmp_path / "mestra").write_text(outra)
    with pytest.raises(ChaveMestraError):
        await preparar_chaves(limpo, tmp_path)
    assert (tmp_path / "mestra").read_text() == outra
    assert await impressoes(limpo) == antes


async def test_arquivo_malformado_lanca_sem_gravar_impressao(limpo: Conexao, tmp_path: Path) -> None:
    (tmp_path / "mestra").write_text("curta")
    with pytest.raises(ErroOperacional, match="Arquivo de chave inválido: mestra"):
        await preparar_chaves(limpo, tmp_path)
    assert await impressoes(limpo) == []


async def test_execucoes_simultaneas_na_mesma_pasta_terminam_com_uma_chave_e_uma_impressao(
    limpo: Conexao, banco: str, tmp_path: Path
) -> None:
    pasta = tmp_path / "p"
    async with (
        asyncpg.create_pool(banco, min_size=2, max_size=2) as pool,
        pool.acquire() as um,
        pool.acquire() as outro,
    ):
        a, b = await asyncio.gather(preparar_chaves(um, pasta), preparar_chaves(outro, pasta))
    assert a == b
    assert await impressoes(limpo) == [impressao_da_chave(a)]
    assert [x.name for x in pasta.iterdir()] == ["mestra"]


async def test_execucoes_simultaneas_em_pastas_diferentes_so_uma_cria_chave(
    limpo: Conexao, banco: str, tmp_path: Path
) -> None:
    pastas = [tmp_path / "um", tmp_path / "outra"]
    async with (
        asyncpg.create_pool(banco, min_size=2, max_size=2) as pool,
        pool.acquire() as um,
        pool.acquire() as outro,
    ):
        resultados = await asyncio.gather(
            preparar_chaves(um, pastas[0]), preparar_chaves(outro, pastas[1]), return_exceptions=True
        )
    assert sum(isinstance(r, ChaveMestraError) for r in resultados) == 1
    assert sum(pasta.exists() for pasta in pastas) == 1
    assert len(await impressoes(limpo)) == 1


# prepararLoginDoApp


async def senha_no_banco(con: Conexao) -> str | None:
    senha: str | None = await con.fetchval("select rolpassword from pg_authid where rolname = 'criarce_app'")
    return senha


@pytest.fixture
async def sem_senha(con: Conexao) -> Conexao:
    await con.execute("alter role criarce_app password null")
    return con


async def test_grava_a_senha_no_arquivo_e_no_papel_e_repetir_mantem_o_arquivo(
    sem_senha: Conexao, tmp_path: Path
) -> None:
    await preparar_login_do_app(sem_senha, tmp_path)
    senha = (tmp_path / "senha-app").read_text()
    assert (await senha_no_banco(sem_senha) or "").startswith("SCRAM-SHA-256$")
    await preparar_login_do_app(sem_senha, tmp_path)
    assert (tmp_path / "senha-app").read_text() == senha
    assert "senha-app" in [a.name for a in tmp_path.iterdir()]


async def test_o_comando_com_a_senha_nao_vai_para_o_log_do_servidor(sem_senha: Conexao, tmp_path: Path) -> None:
    ajustes = (
        "select concat_ws(',', current_setting('log_statement'), current_setting('log_min_error_statement'),"
        " current_setting('log_min_duration_statement'))"
    )
    # A transação de fora mantém o `set local` visível depois que a de dentro termina.
    async with sem_senha.transaction():
        await preparar_login_do_app(sem_senha, tmp_path)
        assert await sem_senha.fetchval(ajustes) == "none,panic,-1"


async def test_execucoes_simultaneas_nao_falham(sem_senha: Conexao, banco: str, tmp_path: Path) -> None:
    async def preparar() -> None:
        con = await asyncpg.connect(banco)
        try:
            await preparar_login_do_app(con, tmp_path)
        finally:
            await con.close()

    await asyncio.gather(*(preparar() for _ in range(4)))
    assert (await senha_no_banco(sem_senha) or "").startswith("SCRAM-SHA-256$")


async def test_falha_sem_a_senha_em_nenhuma_parte_do_erro(sem_senha: Conexao, tmp_path: Path) -> None:
    senha = criar_segredo(tmp_path, "senha-app")
    transacao = sem_senha.transaction()
    await transacao.start()
    try:
        await sem_senha.execute("grant all on security.chave_mestra to app_agent_rw")
        await sem_senha.execute(
            "grant set on parameter log_statement, log_min_error_statement, log_min_duration_statement to app_agent_rw"
        )
        await sem_senha.execute("set local role app_agent_rw")
        with pytest.raises(ErroOperacional, match="42501") as erro:
            await preparar_login_do_app(sem_senha, tmp_path)
        assert erro.value.__cause__ is None and erro.value.__context__ is None
        assert senha not in "".join(traceback.format_exception(erro.value))
    finally:
        await transacao.rollback()
    assert await senha_no_banco(sem_senha) is None
