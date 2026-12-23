"""`conta.test.ts` portado."""

import asyncio
import base64
from dataclasses import replace
from uuid import UUID

import pytest
from conftest import Con, tabela

from criarce.banco import Pool, com_conta
from criarce.erros import ChaveMestraError, ContaInativaError
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import account_hash, derivar_chaves, impressao_da_chave
from criarce.seguranca.conta import SEM_LOGIN, abrir_conta, conferir_chave_mestra

CHAVES = derivar_chaves(b"\x01" * 32)
OUTRAS = derivar_chaves(b"\x02" * 32)
ACESSO = Acesso(UUID("0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"), "5" * 64)


async def test_a_primeira_abertura_cria_a_conta_e_a_segunda_devolve_a_mesma_dek(pool: Pool, con: Con) -> None:
    primeira = await abrir_conta(pool, CHAVES, ACESSO)
    segunda = await abrir_conta(pool, CHAVES, replace(ACESSO, sessao_hash="6" * 64))
    assert primeira.account_hash == account_hash(CHAVES, str(ACESSO.usuario_id))
    assert (primeira.ator_tipo, primeira.ator_id) == ("user", ACESSO.sessao_hash)
    assert len(primeira.dek) == 32
    assert "dek" not in repr(primeira)
    assert segunda == replace(primeira, ator_id="6" * 64)
    (linha,) = await tabela(con, "security.accounts")
    guardada = base64.b64decode(linha["kms_key_ref"])
    assert len(guardada) > 32
    assert primeira.dek not in guardada


async def test_contas_diferentes_tem_hash_e_dek_diferentes(pool: Pool) -> None:
    a, b = await abrir_conta(pool, CHAVES, ACESSO), await abrir_conta(pool, CHAVES, None)
    assert a.account_hash != b.account_hash
    assert a.dek != b.dek


async def test_5_aberturas_concorrentes_criam_uma_conta(pool: Pool, con: Con) -> None:
    abertas = await asyncio.gather(*(abrir_conta(pool, CHAVES, ACESSO) for _ in range(5)))
    assert len({conta.dek for conta in abertas}) == 1
    assert len(await tabela(con, "security.accounts")) == 1


async def test_conta_suspended_lanca_conta_inativa_e_deixa_auditoria_denied(pool: Pool, con: Con) -> None:
    conta = await abrir_conta(pool, CHAVES, ACESSO)
    await con.execute("update security.accounts set status = 'suspended'")
    with pytest.raises(ContaInativaError):
        await abrir_conta(pool, CHAVES, ACESSO)
    (linha,) = await tabela(con, "audit.agent_action_log")
    assert (linha["account_hash"], linha["action_name"]) == (conta.account_hash, "conta.abrir")
    assert (linha["outcome"], linha["metadata"]) == ("denied", {"motivo": "conta_inativa"})


async def test_acesso_nulo_usa_sem_login_e_ator_system(pool: Pool) -> None:
    conta = await abrir_conta(pool, CHAVES, None)
    assert conta.account_hash == account_hash(CHAVES, SEM_LOGIN)
    assert (conta.ator_tipo, conta.ator_id) == ("system", "sem-login")


async def test_conta_criada_com_outra_chave_mestra_lanca_chave_mestra_error(pool: Pool) -> None:
    await abrir_conta(pool, CHAVES, ACESSO)
    with pytest.raises(ChaveMestraError):
        await abrir_conta(pool, OUTRAS, ACESSO)


async def test_impressao_ausente_ou_diferente_lanca_e_so_o_sucesso_e_memorizado(pool: Pool, con: Con) -> None:
    async def recusa() -> None:
        with pytest.raises(ChaveMestraError, match=r"criarce\.operacao migrar.*CHAVES_DIR") as erro:
            await conferir_chave_mestra(pool, CHAVES)
        assert impressao_da_chave(CHAVES) not in str(erro.value)

    await con.execute("delete from security.chave_mestra")
    await recusa()
    await con.execute("insert into security.chave_mestra (impressao) values ($1)", impressao_da_chave(OUTRAS))
    await recusa()
    await con.execute("update security.chave_mestra set impressao = $1", impressao_da_chave(CHAVES))
    await conferir_chave_mestra(pool, CHAVES)
    await con.execute("update security.chave_mestra set impressao = $1", impressao_da_chave(OUTRAS))
    await conferir_chave_mestra(pool, CHAVES)


async def test_o_sucesso_memorizado_de_uma_chave_nao_vale_para_outra(pool: Pool, con: Con) -> None:
    await con.execute("update security.chave_mestra set impressao = $1", impressao_da_chave(CHAVES))
    await conferir_chave_mestra(pool, CHAVES)
    with pytest.raises(ChaveMestraError):
        await conferir_chave_mestra(pool, OUTRAS)


# O pg_sleep mantém a conexão ocupada: consultas simultâneas passam por todas as conexões do pool.
CONTEXTO = "select current_user::text, nullif(current_setting('app.account_hash', true), ''), pg_sleep(0.05)::text"


async def test_com_conta_roda_como_app_agent_rw_e_com_o_hash_da_conta(pool: Pool) -> None:
    async with com_conta(pool, "a" * 64) as tx:
        linha = await tx.fetchrow(CONTEXTO)
    assert linha and tuple(linha)[:2] == ("app_agent_rw", "a" * 64)


async def test_com_conta_nao_deixa_papel_nem_conta_na_conexao_depois_de_commit_ou_rollback(pool: Pool) -> None:
    async def usar(falhar: bool) -> None:
        async with com_conta(pool, "a" * 64) as tx:
            await tx.fetchrow(CONTEXTO)
            if falhar:
                raise RuntimeError("desfaz")

    for falhar in (False, True):
        resultados = await asyncio.gather(*(usar(falhar) for _ in range(5)), return_exceptions=True)
        assert [str(r) for r in resultados] == ["desfaz" if falhar else "None"] * 5
        limpas = await asyncio.gather(*(pool.fetchrow(CONTEXTO) for _ in range(5)))
        assert {tuple(linha)[:2] for linha in limpas if linha} == {("criarce_app", None)}
