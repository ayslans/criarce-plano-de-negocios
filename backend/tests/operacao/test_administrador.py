"""O comando `administrador` e a consulta de documentos que o aceite de convite também usa."""

import asyncio
from pathlib import Path

import pytest
from conftest import Con, esperar_travas, formar_equipe, sair_da_equipe
from conftest import SemVersao as RepositorioPlanos

from criarce.banco import Pool, com_conta, conexao, criar_pool
from criarce.config import Config
from criarce.login.papeis import tem_documentos
from criarce.login.sessoes import Acesso, criar_sessao
from criarce.operacao.__main__ import main
from criarce.operacao.administrador import definir_administrador
from criarce.planos.repositorio import gravar_plano
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta, travar_participacao

from .conftest import ANA, BIA, EMAIL, ENTIDADES, SESSAO, plano

pytestmark = pytest.mark.usefixtures("pessoas")


async def tipo(con: Con) -> str:
    valor: str = await con.fetchval("select tipo from users where id = $1", ANA)
    return valor


async def virar(con: Con, novo: str) -> None:
    await con.execute("update users set tipo = $2 where id = $1", ANA, novo)


async def test_definido_e_retirado(pool: Pool, chaves: Chaves, con: Con) -> None:
    assert await definir_administrador(pool, chaves, f" {EMAIL.upper()} ") == "definido"
    assert await tipo(con) == "criarce"
    assert await definir_administrador(pool, chaves, EMAIL, retirar=True) == "retirado"
    assert await tipo(con) == "startup"
    # A consulta de documentos não cria a conta de quem nunca teve plano.
    assert await con.fetchval("select count(*) from security.accounts") == 0


async def test_usuario_inexistente(pool: Pool, chaves: Chaves) -> None:
    assert await definir_administrador(pool, chaves, "ninguem@exemplo.com") == "usuario_inexistente"


async def test_tem_documentos(pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos) -> None:
    await de_ana.criar("Plano")
    assert await definir_administrador(pool, chaves, EMAIL) == "tem_documentos"
    assert await tipo(con) == "startup"


async def test_quem_participa_de_uma_equipe_nao_vira_administrador(pool: Pool, chaves: Chaves, con: Con) -> None:
    await formar_equipe(con, pool, chaves, ANA)
    assert await definir_administrador(pool, chaves, EMAIL) == "tem_documentos"
    assert await tipo(con) == "startup"
    await sair_da_equipe(con, ANA)
    assert await definir_administrador(pool, chaves, EMAIL) == "definido"


async def test_a_mudanca_de_tipo_espera_o_documento_que_esta_sendo_gravado(
    pool: Pool, chaves: Chaves, con: Con
) -> None:
    conta = await abrir_conta(pool, chaves, Acesso(ANA, SESSAO))
    async with com_conta(pool, conta.account_hash) as gravando:
        await travar_participacao(gravando, conta)
        await gravar_plano(gravando, conta, chaves, plano("p1", "Plano"), 201)
        mudanca = asyncio.create_task(definir_administrador(pool, chaves, EMAIL))
        await esperar_travas(con)
        assert not mudanca.done()
    assert await asyncio.wait_for(mudanca, 10) == "tem_documentos"
    assert await tipo(con) == "startup"


@pytest.mark.parametrize("retirar", [False, True])
async def test_outro_tipo(retirar: bool, pool: Pool, chaves: Chaves, con: Con) -> None:
    await virar(con, "mentor")
    assert await definir_administrador(pool, chaves, EMAIL, retirar=retirar) == "outro_tipo"
    assert await tipo(con) == "mentor"


async def test_sem_mudanca_em_quem_nao_e_administrador(pool: Pool, chaves: Chaves) -> None:
    assert await definir_administrador(pool, chaves, EMAIL, retirar=True) == "sem_mudanca"


async def test_repetir_nao_altera_nada(pool: Pool, chaves: Chaves, con: Con) -> None:
    await definir_administrador(pool, chaves, EMAIL)
    await criar_sessao(pool, ANA)
    antes = await con.fetchrow("select * from users where id = $1", ANA)
    assert await definir_administrador(pool, chaves, EMAIL) == "sem_mudanca"
    assert await con.fetchrow("select * from users where id = $1", ANA) == antes
    assert await con.fetchval("select count(*) from sessoes where encerrada_em is null") == 1


async def test_retirar_encerra_as_sessoes(pool: Pool, chaves: Chaves, con: Con) -> None:
    await definir_administrador(pool, chaves, EMAIL)
    for usuario in (ANA, ANA, BIA):
        await criar_sessao(pool, usuario)
    await definir_administrador(pool, chaves, EMAIL, retirar=True)
    abertas = await con.fetch("select user_id from sessoes where encerrada_em is null")
    assert [linha["user_id"] for linha in abertas] == [BIA]


async def test_perfil_sem_documentos_nao_impede(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    # Conta aberta, um plano já removido e um registro de outro tipo.
    plano = await de_ana.criar("Plano")
    await con.execute(f"update {ENTIDADES} set status = 'tombstoned'")
    await con.execute(
        f"insert into {ENTIDADES} (account_hash, entity_id, canonical_fingerprint, payload_jsonb, entity_type,"
        " natural_key_hash) select account_hash, gen_random_uuid(), canonical_fingerprint, payload_jsonb, 'perfil',"
        f" natural_key_hash from {ENTIDADES}"
    )
    assert plano and await definir_administrador(pool, chaves, EMAIL) == "definido"


# Como criarce_app, que as rotas usam: a mesma transação lê a conta, volta ao app e grava em `users`.
async def test_tem_documentos_devolve_a_conexao_ao_app(url_app: str, chaves: Chaves, pasta_de_chaves: Path) -> None:
    async with criar_pool(Config(url_app, None, False, str(pasta_de_chaves))) as app:
        await RepositorioPlanos(app, chaves, Acesso(ANA, SESSAO)).criar("Plano")
        await abrir_conta(app, chaves, Acesso(BIA, SESSAO))
        async with conexao(app) as con, con.transaction():
            assert await tem_documentos(con, chaves, ANA)
            assert not await tem_documentos(con, chaves, BIA)
            estado = await con.fetchrow("select current_user, current_setting('app.account_hash', true)")
            assert estado and tuple(estado) == ("criarce_app", "")
            await con.execute("update users set tipo = 'mentor' where id = $1", BIA)


async def test_mensagem_nao_repete_o_email(
    banco: str,
    con: Con,
    de_ana: RepositorioPlanos,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    async def rodar(*argumentos: str) -> tuple[int, str]:
        codigo = await asyncio.to_thread(main, ["administrador", *argumentos])
        saida = "".join(capsys.readouterr())
        assert "exemplo.com" not in saida
        return codigo, saida

    monkeypatch.setenv("DATABASE_URL", banco)
    for argumentos in ((), ("--retirar",), ("--retirar", EMAIL), (EMAIL, "--outra")):
        codigo, saida = await rodar(*argumentos)
        assert codigo == 1 and "npm run db:administrador -- <e-mail> [--retirar]" in saida
    codigo, saida = await rodar("ninguem@exemplo.com")
    assert codigo == 1
    assert "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes." in saida
    for argumentos, trecho in (
        ((EMAIL,), "definido"),
        ((EMAIL,), "já administra"),
        ((EMAIL, "--retirar"), "retirada"),
        ((EMAIL, "--retirar"), "não administra"),
    ):
        codigo, saida = await rodar(*argumentos)
        assert codigo == 0 and trecho in saida
    await virar(con, "mentor")
    codigo, saida = await rodar(EMAIL)
    assert codigo == 1 and "mentor" in saida
    await virar(con, "startup")
    await de_ana.criar("Plano")
    codigo, saida = await rodar(EMAIL)
    assert codigo == 1 and "documentos" in saida
