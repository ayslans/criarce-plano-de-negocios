"""`conta.test.ts` portado."""

import asyncio
import base64
from dataclasses import replace
from uuid import UUID

import pytest
from conftest import Con, esperar_travas, formar_equipe, participar, sair_da_equipe, tabela
from cryptography.exceptions import InvalidTag

from criarce.banco import Pool, com_conta, conexao
from criarce.equipes.nome import abrir_nome, selar_nome
from criarce.erros import ChaveMestraError, ContaInativaError
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import account_hash, derivar_chaves, impressao_da_chave
from criarce.seguranca.conta import (
    SEM_LOGIN,
    Conta,
    ContaMudou,
    abrir_conta,
    abrir_conta_da_equipe,
    abrir_conta_pessoal,
    conferir_chave_mestra,
    travar_participacao,
    travar_pessoas,
)

CHAVES = derivar_chaves(b"\x01" * 32)
OUTRAS = derivar_chaves(b"\x02" * 32)
ACESSO = Acesso(UUID("0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"), "5" * 64)
BIA = Acesso(UUID("4a1d3c0e-93b5-4d0f-8a53-6f1b8c1f2b22"), "6" * 64)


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


# A conta da equipe


async def test_quem_nao_tem_equipe_usa_a_propria_conta(pool: Pool) -> None:
    conta = await abrir_conta(pool, CHAVES, ACESSO)
    assert conta == await abrir_conta_pessoal(pool, CHAVES, ACESSO)
    assert (conta.usuario_id, conta.equipe_id) == (ACESSO.usuario_id, None)


async def test_com_participacao_ativa_vale_a_conta_da_equipe_e_o_ator_continua_a_sessao(pool: Pool, con: Con) -> None:
    pessoal = await abrir_conta(pool, CHAVES, ACESSO)
    equipe_id = await formar_equipe(con, pool, CHAVES, ACESSO.usuario_id, BIA.usuario_id)
    ana, bia = await abrir_conta(pool, CHAVES, ACESSO), await abrir_conta(pool, CHAVES, BIA)
    assert ana == await abrir_conta_da_equipe(pool, CHAVES, equipe_id, ACESSO)
    assert (ana.account_hash, ana.dek, ana.equipe_id) == (bia.account_hash, bia.dek, equipe_id)
    assert (ana.ator_tipo, ana.ator_id, ana.usuario_id) == ("user", ACESSO.sessao_hash, ACESSO.usuario_id)
    assert (bia.ator_id, bia.usuario_id) == (BIA.sessao_hash, BIA.usuario_id)
    assert pessoal.account_hash != ana.account_hash and pessoal.dek != ana.dek
    assert await abrir_conta_pessoal(pool, CHAVES, ACESSO) == pessoal


async def test_depois_da_saida_volta_a_conta_pessoal(pool: Pool, con: Con) -> None:
    await formar_equipe(con, pool, CHAVES, ACESSO.usuario_id, BIA.usuario_id)
    await sair_da_equipe(con, ACESSO.usuario_id)
    assert await abrir_conta(pool, CHAVES, ACESSO) == await abrir_conta_pessoal(pool, CHAVES, ACESSO)
    assert (await abrir_conta(pool, CHAVES, BIA)).equipe_id


async def test_o_sujeito_da_equipe_nao_coincide_com_o_de_uma_pessoa_de_mesmo_id(pool: Pool, con: Con) -> None:
    pessoa = await abrir_conta_pessoal(pool, CHAVES, ACESSO)
    equipe = await abrir_conta_da_equipe(pool, CHAVES, ACESSO.usuario_id, ACESSO)
    assert pessoa.account_hash != equipe.account_hash and pessoa.dek != equipe.dek
    sujeitos = {c["external_subject_ref"] for c in await tabela(con, "security.accounts")}
    assert sujeitos == {str(ACESSO.usuario_id), f"equipe:{ACESSO.usuario_id}"}


async def test_sem_login_ninguem_e_de_equipe(pool: Pool, con: Con) -> None:
    await formar_equipe(con, pool, CHAVES, ACESSO.usuario_id)
    conta = await abrir_conta(pool, CHAVES, None)
    assert conta == await abrir_conta_pessoal(pool, CHAVES, None)
    assert (conta.account_hash, conta.usuario_id, conta.equipe_id) == (account_hash(CHAVES, SEM_LOGIN), None, None)


async def travar(pool: Pool, conta: Conta) -> bool | None:
    """`entrou`, ou `None` se a conta ainda vale."""
    try:
        async with com_conta(pool, conta.account_hash) as tx:
            await travar_participacao(tx, conta)
    except ContaMudou as mudou:
        return mudou.entrou
    return None


async def test_travar_a_participacao_confere_se_a_conta_ainda_e_a_mesma(pool: Pool, con: Con) -> None:
    pessoal = await abrir_conta(pool, CHAVES, ACESSO)
    assert await travar(pool, pessoal) is None
    equipe_id = await formar_equipe(con, pool, CHAVES, ACESSO.usuario_id)
    da_equipe = await abrir_conta(pool, CHAVES, ACESSO)
    assert (await travar(pool, pessoal), await travar(pool, da_equipe)) == (True, None)
    await sair_da_equipe(con, ACESSO.usuario_id)
    assert (await travar(pool, pessoal), await travar(pool, da_equipe)) == (None, False)
    # Em outra equipe, a anterior também não vale. De volta à mesma, vale.
    await formar_equipe(con, pool, CHAVES, ACESSO.usuario_id)
    assert await travar(pool, da_equipe) is False
    await sair_da_equipe(con, ACESSO.usuario_id)
    await participar(con, equipe_id, ACESSO.usuario_id)
    assert await travar(pool, da_equipe) is None
    # Sem pessoa, não há participação a conferir.
    assert await travar(pool, await abrir_conta(pool, CHAVES, None)) is None


async def test_gravacoes_da_mesma_pessoa_nao_esperam_uma_pela_outra(pool: Pool) -> None:
    conta = await abrir_conta(pool, CHAVES, ACESSO)
    async with asyncio.timeout(10), com_conta(pool, conta.account_hash) as uma:
        await travar_participacao(uma, conta)
        assert await travar(pool, conta) is None


async def test_travar_pessoas_espera_quem_grava_e_segue_a_ordem_dos_ids(pool: Pool, con: Con) -> None:
    conta = await abrir_conta(pool, CHAVES, ACESSO)
    assert ACESSO.usuario_id < BIA.usuario_id

    async def mudar() -> None:
        async with conexao(pool) as outra, outra.transaction():
            await travar_pessoas(outra, [BIA.usuario_id, ACESSO.usuario_id, BIA.usuario_id])

    async with com_conta(pool, conta.account_hash) as gravando:
        await travar_participacao(gravando, conta)
        mudanca = asyncio.create_task(mudar())
        await esperar_travas(con)
        # À espera da primeira, ainda não pegou a segunda.
        assert await travar(pool, await abrir_conta(pool, CHAVES, BIA)) is None
        assert not mudanca.done()
    await asyncio.wait_for(mudanca, 10)


async def test_o_nome_da_startup_fica_ilegivel_no_banco_e_so_abre_na_propria_equipe(pool: Pool, con: Con) -> None:
    nome = "Startup-Sigilosa \ud800"
    equipe_id = await formar_equipe(con, pool, CHAVES, startup=nome)
    envelope = await con.fetchval("select nome_envelope from equipes")
    assert abrir_nome(CHAVES, equipe_id, envelope) == nome
    assert b"Startup-Sigilosa" not in envelope
    assert selar_nome(CHAVES, equipe_id, nome) != envelope
    for chaves, id_ in ((CHAVES, BIA.usuario_id), (OUTRAS, equipe_id)):
        with pytest.raises(InvalidTag):
            abrir_nome(chaves, id_, envelope)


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
