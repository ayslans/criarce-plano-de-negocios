"""`migrar-legados.test.ts` e `preparar-seguranca.test.ts` portados, e a troca de um backend pelo outro."""

import asyncio
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any
from uuid import uuid4

import asyncpg
import pytest
from conftest import RAIZ, Con, tabela

from criarce.banco import Pool, conexao
from criarce.erros import ChaveMestraError
from criarce.login.sessoes import Acesso
from criarce.operacao.__main__ import main
from criarce.operacao.copiar import Resultado
from criarce.operacao.legados import ler_plano_legado, migrar_legados
from criarce.operacao.vincular import vincular_plano
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.schema import plano_padrao
from criarce.seguranca.chaves import Chaves, derivar_chaves

from .conftest import ANA, BIA, EMAIL, ENTIDADES, LEDGER, SESSAO, Legado, plano

DA_ANA, DA_BIA = plano("plano-ana", "Ana ME"), plano("plano_bia", "Bia ME")
SEM_DONO = plano("Antigo-1", "Sem dono")
SIGILOSO = "update plano_secoes set dados = '\"conteúdo sigiloso\"' where plano_id = $1 and secao = 'capa'"


@pytest.fixture
async def legados(pessoas: None, inserir_legado: Legado) -> None:
    await inserir_legado(DA_ANA, ANA)
    await inserir_legado(DA_BIA, BIA)
    await inserir_legado(SEM_DONO)


# plan-repository-sql.test.ts


async def test_ler_plano_legado_monta_o_plano_das_tabelas_antigas_e_completa_secoes_ausentes(
    pool: Pool, con: Con, inserir_legado: Legado
) -> None:
    async with conexao(pool) as tx:
        assert await ler_plano_legado(tx, "inexistente") is None
        await inserir_legado(DA_ANA)
        assert await ler_plano_legado(tx, DA_ANA.id) == DA_ANA
        await con.execute("delete from plano_secoes where secao = 'marketing'")
        await con.execute("delete from plano_avaliacoes")
        lido = await ler_plano_legado(tx, DA_ANA.id)
    padrao = plano_padrao("").marketing
    assert lido == DA_ANA.model_copy(update={"marketing": padrao, "avaliacoes": {}})


# migrarLegados


async def test_cada_plano_aparece_igual_so_para_o_dono_certo(
    legados: None, pool: Pool, chaves: Chaves, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=3)
    de_bia = RepositorioPlanos(pool, chaves, Acesso(BIA, SESSAO))
    for repo, dado in ((de_ana, DA_ANA), (de_bia, DA_BIA), (sem_login, SEM_DONO)):
        assert await repo.obter(dado.id) == dado
        assert [p["id"] for p in await repo.listar()] == [dado.id]


async def test_repetir_so_ignora_e_as_gravacoes_sao_do_ator_system(
    legados: None, pool: Pool, chaves: Chaves, con: Con
) -> None:
    await migrar_legados(pool, chaves)
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=3)
    gravadas = await tabela(con, LEDGER)
    assert len(gravadas) == 3
    for t in gravadas:
        campos = [t[c] for c in ("operation", "actor_type", "actor_id", "status")]
        assert campos == ["plano.migrar", "system", "migracao", "committed"]
        assert t["idempotency_key"] == f"migracao:{t['request_hash']}"


async def test_plano_editado_depois_da_migracao_nao_volta_atras(
    legados: None, pool: Pool, chaves: Chaves, de_ana: RepositorioPlanos
) -> None:
    await migrar_legados(pool, chaves)
    editado = await de_ana.salvar_secao(DA_ANA.id, "capa", {"empresa": "Editada"})
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=3)
    assert await de_ana.obter(DA_ANA.id) == editado


async def test_plano_corrompido_vira_falha_com_o_id_e_os_demais_migram(
    legados: None, pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await con.execute(SIGILOSO, DA_BIA.id)
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=2, falhas=[(DA_BIA.id, "ValidationError: capa")])
    assert await de_ana.obter(DA_ANA.id) == DA_ANA
    assert await sem_login.obter(SEM_DONO.id) == SEM_DONO


async def test_conta_suspensa_vira_falha_so_para_os_planos_dela(
    legados: None, pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    await de_ana.listar()
    await con.execute("update security.accounts set status = 'suspended'")
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=2, falhas=[(DA_ANA.id, "A conta não está ativa")])


async def test_falha_geral_do_banco_interrompe_em_vez_de_contar_como_defeito_de_cada_plano(
    legados: None, pool: Pool, chaves: Chaves, con: Con
) -> None:
    await con.execute(
        "create function public.sem_disco() returns trigger language plpgsql as"
        " $$ begin raise exception 'x' using errcode = 'disk_full'; end $$"
    )
    await con.execute(
        f"create trigger sem_disco before insert on {ENTIDADES} for each row execute function public.sem_disco()"
    )
    with pytest.raises(asyncpg.DiskFullError):
        await migrar_legados(pool, chaves)
    await con.execute("drop function public.sem_disco() cascade")
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=3)


async def test_conta_criada_com_outra_chave_mestra_interrompe(
    legados: None, pool: Pool, chaves: Chaves, con: Con
) -> None:
    await con.execute(
        "insert into security.accounts (account_hash, external_subject_ref) values ($1, $2)", "0" * 64, str(ANA)
    )
    with pytest.raises(ChaveMestraError):
        await migrar_legados(pool, chaves)


async def test_as_tabelas_antigas_nao_mudam(legados: None, pool: Pool, chaves: Chaves, con: Con) -> None:
    async def antigas() -> list[Any]:
        nomes = ("planos", "plano_secoes", "plano_avaliacoes", "plano_alteracoes")
        return [await con.fetch(f"select * from {nome} t order by t::text") for nome in nomes]

    await con.execute("insert into sessoes (token_hash, user_id, expira_em) values ($1, $2, now())", SESSAO, ANA)
    await con.execute(
        "insert into plano_alteracoes (plano_id, secao, sessao_hash) values ($1, 'capa', $2)", DA_ANA.id, SESSAO
    )
    antes = await antigas()
    await migrar_legados(pool, chaves)
    assert await vincular_plano(pool, chaves, EMAIL, SEM_DONO.id) == "vinculado"
    await migrar_legados(pool, chaves)
    assert await antigas() == antes


async def test_com_a_chave_de_outro_banco_para_antes_de_gravar(
    legados: None, pool: Pool, chaves: Chaves, con: Con
) -> None:
    with pytest.raises(ChaveMestraError):
        await migrar_legados(pool, derivar_chaves(b"\x09" * 32))
    assert await tabela(con, ENTIDADES) == []


# preparar-seguranca.test.ts


type Saida = tuple[int, str, str]


@pytest.fixture
def rodar(banco: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> Any:
    monkeypatch.setenv("DATABASE_URL", banco)

    async def _rodar() -> Saida:
        codigo = await asyncio.to_thread(main, ["migrar"])
        return codigo, *capsys.readouterr()

    return _rodar


async def test_plano_com_defeito_e_avisado_e_nao_impede_o_inicio_os_demais_sao_convertidos(
    rodar: Any, chaves: Chaves, con: Con, inserir_legado: Legado
) -> None:
    for plano_id in ("bom", "ruim"):
        await inserir_legado(plano(plano_id, "x"))
    await con.execute(SIGILOSO, "ruim")
    assert await rodar() == (
        0,
        (
            "Migrações aplicadas: 0.\n"
            "Chaves conferidas. Planos convertidos: 1 inseridos, 0 atualizados, 0 ignorados, 1 com falha.\n"
        ),
        (
            "Falha no plano ruim: ValidationError: capa\n"
            "Os planos com falha continuam intactos na tabela antiga. Depois de corrigir a causa, "
            "python -m criarce.operacao migrar tenta de novo.\n"
        ),
    )


async def test_falha_geral_na_conversao_termina_com_codigo_1_sem_culpar_o_plano(
    rodar: Any, chaves: Chaves, con: Con, inserir_legado: Legado
) -> None:
    await inserir_legado(plano("bom", "x"))
    await con.execute(
        "insert into security.accounts (account_hash, external_subject_ref) values ($1, 'sem-login')", "0" * 64
    )
    codigo, _, erro = await rodar()
    assert codigo == 1 and erro.startswith("Preparo interrompido: A chave mestra não corresponde")
    assert "Falha no plano" not in erro


async def test_falha_no_preparo_das_chaves_termina_com_codigo_1(
    rodar: Any, chaves: Chaves, pasta_de_chaves: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert (await rodar())[0] == 0
    (pasta_de_chaves / "mestra").unlink()
    codigo, _, erro = await rodar()
    assert codigo == 1 and "Restaure o arquivo do backup" in erro
    monkeypatch.setenv("DATABASE_URL", "")
    codigo, _, erro = await rodar()
    assert codigo == 1 and "DATABASE_URL não definida" in erro


# A troca dos backends, e a volta: o que um converteu ou vinculou, o outro reconhece.


async def test_o_typescript_e_o_python_reconhecem_as_conversoes_um_do_outro(
    rodar: Any,
    legados: None,
    pool: Pool,
    chaves: Chaves,
    con: Con,
    inserir_legado: Legado,
    de_ana: RepositorioPlanos,
    sem_login: RepositorioPlanos,
) -> None:
    npx = shutil.which("npx")
    assert npx, "Instale o Node e rode `npm ci` na raiz do repositório."

    async def no_typescript(script: str, *argumentos: str) -> str:
        comando = [npx, "--no-install", "tsx", f"scripts/{script}.ts", *argumentos]
        r = await asyncio.to_thread(
            subprocess.run, comando, cwd=RAIZ, env={**os.environ}, capture_output=True, encoding="utf-8", check=True
        )
        return r.stdout

    async def repeticoes() -> int:
        n: int = await con.fetchval("select count(*) from audit.agent_action_log where outcome = 'replayed'")
        return n

    assert "3 inseridos" in await no_typescript("preparar-seguranca")
    assert "0 inseridos, 0 atualizados, 3 ignorados, 0 com falha" in (await rodar())[1]
    # Pela chave do pedido, e não só pela data.
    assert await repeticoes() == 3

    novo = plano(f"novo-{uuid4()}", "Convertido pelo Python")
    await inserir_legado(novo)
    assert "1 inseridos, 0 atualizados, 3 ignorados" in (await rodar())[1]
    assert "0 inseridos, 0 atualizados, 4 ignorados" in await no_typescript("preparar-seguranca")

    # Um vínculo em cada backend; nenhum dos dois devolve o plano à conta sem dono.
    await no_typescript("vincular-plano", EMAIL, SEM_DONO.id)
    assert await vincular_plano(pool, chaves, EMAIL, novo.id) == "vinculado"
    assert "4 ignorados" in (await rodar())[1]
    assert "4 ignorados" in await no_typescript("preparar-seguranca")
    assert await sem_login.listar() == []
    for dado in (DA_ANA, SEM_DONO, novo):
        assert await de_ana.obter(dado.id) == dado
