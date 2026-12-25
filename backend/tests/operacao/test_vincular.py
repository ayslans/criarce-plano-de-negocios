"""O bloco `vincularPlano` de `migrar-legados.test.ts` portado, e o comando `vincular`."""

import asyncio
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any

import pytest
from conftest import Con, formar_equipe, mudar_durante, sair_da_equipe, tabela
from conftest import SemVersao as RepositorioPlanos

from criarce.banco import Pool, com_conta, criar_pool
from criarce.config import Config
from criarce.erros import ErroOperacional
from criarce.login.sessoes import Acesso
from criarce.operacao import vincular
from criarce.operacao.__main__ import main
from criarce.operacao.copiar import Resultado, descrever
from criarce.operacao.importar import importar_planos
from criarce.operacao.legados import migrar_legados
from criarce.operacao.vincular import vincular_plano
from criarce.planos.repositorio import gravar_plano
from criarce.planos.schema import Plano
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import SEM_LOGIN, abrir_conta

from .conftest import ANA, BIA, EMAIL, ENTIDADES, LEDGER, SESSAO, Legado, plano

pytestmark = pytest.mark.usefixtures("pessoas")

DADO = plano("p1", "Sem dono")
MAIS_NOVA, FUTURO = "2026-06-01T00:00:00.000Z", "2099-01-01T00:00:00.000Z"
RECUSA = "mesma data.*conteúdo diferente"
REPETIR = "Repita o comando com o mesmo e-mail até concluir"
EMAIL_BIA = "bia@exemplo.com"

type Importar = Callable[..., Awaitable[Resultado]]
type Vincular = Callable[[], Awaitable[str]]


def com(**campos: Any) -> Plano:
    return DADO.model_copy(update=campos)


OUTRO = com(nome="Conteúdo sigiloso")


@pytest.fixture
def importar(pool: Pool, chaves: Chaves) -> Importar:
    async def _importar(dado: Plano, usuario_id: Any = None) -> Resultado:
        async def obter(_: str) -> Plano | None:
            return dado

        return await importar_planos(pool, chaves, [dado.id], obter, usuario_id)

    return _importar


@pytest.fixture
def vincular_p1(pool: Pool, chaves: Chaves) -> Vincular:
    return lambda: vincular_plano(pool, chaves, EMAIL, "p1")


# Só a remoção na origem falha, como numa queda logo depois da cópia.
async def cair_antes_de_remover(con: Con, vincular_p1: Vincular) -> None:
    await con.execute(
        "create function public.queda() returns trigger language plpgsql as $$ begin raise exception 'queda'; end $$"
    )
    await con.execute(
        f"create trigger queda before update on {ENTIDADES} for each row when (new.status = 'tombstoned')"
        " execute function public.queda()"
    )
    with pytest.raises(ErroOperacional, match=REPETIR):
        await vincular_p1()
    await con.execute("drop function public.queda() cascade")


# Executa `edicao` uma vez, depois da cópia para o destino e antes da remoção.
def editar_no_meio(monkeypatch: pytest.MonkeyPatch, edicao: Callable[[], Awaitable[Any]]) -> None:
    original = vincular.copiar
    pendentes = [edicao]

    async def copiar(*argumentos: Any) -> Any:
        r = await original(*argumentos)
        if pendentes:
            await pendentes.pop()()
        return r

    monkeypatch.setattr(vincular, "copiar", copiar)


async def gravar_na_origem(pool: Pool, chaves: Chaves) -> None:
    conta = await abrir_conta(pool, chaves, None)
    async with com_conta(pool, conta.account_hash) as con:
        await gravar_plano(con, conta, chaves, OUTRO, 200)


async def test_o_plano_passa_para_a_pessoa_com_o_mesmo_id_e_fica_tombstoned_em_sem_login(
    importar: Importar, pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await importar(DADO)
    assert await vincular_plano(pool, chaves, f" {EMAIL.upper()} ", "p1") == "vinculado"
    assert await de_ana.obter("p1") == DADO
    assert await sem_login.obter("p1") is None
    assert await sem_login.listar() == []
    da_origem, da_ana = account_hash(chaves, SEM_LOGIN), account_hash(chaves, str(ANA))
    entidade = await con.fetchrow(
        f"select status, tombstone_reason, current_version from {ENTIDADES} where account_hash = $1", da_origem
    )
    assert entidade and tuple(entidade) == ("tombstoned", "vinculado", 2)
    versoes = await con.fetch(
        "select version, status_at_version from entities.entity_versions where account_hash = $1 order by version",
        da_origem,
    )
    assert [tuple(v) for v in versoes] == [(1, "active"), (2, "tombstoned")]
    campos = ("operation", "account_hash", "actor_type", "actor_id", "status")
    assert [tuple(t[c] for c in campos) for t in (await tabela(con, LEDGER))[1:]] == [
        ("plano.vincular", da_ana, "system", "vinculo", "committed"),
        ("plano.remover", da_origem, "system", "vinculo", "committed"),
    ]
    assert await vincular_plano(pool, chaves, EMAIL, "p1") == "plano_inexistente"


async def test_email_ou_plano_desconhecido_nao_muda_nada(
    importar: Importar, pool: Pool, chaves: Chaves, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await importar(DADO)
    assert await vincular_plano(pool, chaves, "ninguem@exemplo.com", "p1") == "usuario_inexistente"
    assert await vincular_plano(pool, chaves, EMAIL, "outro") == "plano_inexistente"
    assert await sem_login.obter("p1") == DADO
    assert await de_ana.listar() == []


async def test_importar_ou_migrar_de_novo_nao_recria_em_sem_login_o_plano_ja_vinculado(
    importar: Importar,
    inserir_legado: Legado,
    vincular_p1: Vincular,
    pool: Pool,
    chaves: Chaves,
    con: Con,
    de_ana: RepositorioPlanos,
    sem_login: RepositorioPlanos,
) -> None:
    await inserir_legado(DADO)
    await migrar_legados(pool, chaves)
    await vincular_p1()
    assert await importar(DADO) == Resultado(ignorados=1)
    assert await importar(com(atualizadoEm=MAIS_NOVA)) == Resultado(ignorados=1)
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
    await con.execute("update planos set atualizado_em = '2026-06-01T00:00:00Z'")
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
    assert await sem_login.listar() == []
    assert await de_ana.obter("p1") == DADO


async def test_nao_sobrescreve_a_versao_mais_nova_que_a_pessoa_ja_tem(
    importar: Importar, vincular_p1: Vincular, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    mais_novo = plano("p1", "Da Ana", MAIS_NOVA)
    await importar(mais_novo, ANA)
    await importar(DADO)
    assert await vincular_p1() == "vinculado"
    assert await de_ana.obter("p1") == mais_novo
    assert await sem_login.obter("p1") is None


async def test_queda_entre_a_copia_e_a_remocao_o_plano_fica_nas_duas_contas_e_repetir_conclui(
    importar: Importar, vincular_p1: Vincular, con: Con, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await importar(DADO)
    await cair_antes_de_remover(con, vincular_p1)
    assert await sem_login.obter("p1") == DADO
    editado = await de_ana.salvar_secao("p1", "capa", {"empresa": "Editada por Ana"})
    assert await vincular_p1() == "vinculado"
    assert await de_ana.obter("p1") == editado
    assert await sem_login.obter("p1") is None


@pytest.mark.parametrize("atualizado_em", [DADO.atualizadoEm, FUTURO], ids=["no passado", "adiante do relogio"])
async def test_edicao_entre_a_copia_e_a_remocao_chega_a_pessoa(
    atualizado_em: str,
    importar: Importar,
    vincular_p1: Vincular,
    monkeypatch: pytest.MonkeyPatch,
    de_ana: RepositorioPlanos,
    sem_login: RepositorioPlanos,
) -> None:
    await importar(com(atualizadoEm=atualizado_em))
    editar_no_meio(monkeypatch, lambda: sem_login.salvar_secao("p1", "capa", {"empresa": "Durante"}))
    assert await vincular_p1() == "vinculado"
    lido = await de_ana.obter("p1")
    assert lido and lido.capa.empresa == "Durante"
    assert await sem_login.obter("p1") is None


async def test_edicao_em_sem_login_depois_da_queda_e_antes_de_repetir_chega_a_pessoa(
    importar: Importar, vincular_p1: Vincular, con: Con, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await importar(com(atualizadoEm=FUTURO))
    await cair_antes_de_remover(con, vincular_p1)
    editado = await sem_login.salvar_secao("p1", "capa", {"empresa": "Depois da queda"})
    assert await vincular_p1() == "vinculado"
    assert await de_ana.obter("p1") == editado
    assert await sem_login.obter("p1") is None


async def test_plano_adiante_do_relogio_nas_duas_contas_a_edicao_de_sem_login_chega_a_pessoa(
    importar: Importar, vincular_p1: Vincular, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await importar(com(atualizadoEm=FUTURO))
    await importar(com(atualizadoEm=FUTURO), ANA)
    editado = await sem_login.salvar_secao("p1", "capa", {"empresa": "Editada"})
    assert await vincular_p1() == "vinculado"
    assert await de_ana.obter("p1") == editado


# mesma data com conteúdo diferente


async def test_recusa_sem_remover_nem_sobrescrever_e_volta_a_funcionar_depois_que_a_pessoa_edita(
    importar: Importar, vincular_p1: Vincular, de_ana: RepositorioPlanos, sem_login: RepositorioPlanos
) -> None:
    await importar(DADO)
    await importar(OUTRO, ANA)
    with pytest.raises(ErroOperacional, match=RECUSA) as erro:
        await vincular_p1()
    assert "sigiloso" not in descrever(erro.value) and "exemplo.com" not in descrever(erro.value)
    assert await sem_login.obter("p1") == DADO
    assert await de_ana.obter("p1") == OUTRO

    editado = await de_ana.salvar_secao("p1", "capa", {"empresa": "Escolha de Ana"})
    assert await vincular_p1() == "vinculado"
    assert await de_ana.obter("p1") == editado


async def test_a_versao_e_nao_a_data_revela_a_mudanca_da_origem_entre_a_copia_e_a_remocao(
    importar: Importar,
    vincular_p1: Vincular,
    pool: Pool,
    chaves: Chaves,
    monkeypatch: pytest.MonkeyPatch,
    sem_login: RepositorioPlanos,
) -> None:
    await importar(DADO)
    editar_no_meio(monkeypatch, lambda: gravar_na_origem(pool, chaves))
    with pytest.raises(ErroOperacional, match=RECUSA):
        await vincular_p1()
    assert await sem_login.obter("p1") == OUTRO


async def test_a_mudanca_da_origem_depois_de_uma_queda_nao_repete_o_resultado_antigo(
    importar: Importar,
    vincular_p1: Vincular,
    pool: Pool,
    chaves: Chaves,
    con: Con,
    sem_login: RepositorioPlanos,
) -> None:
    await importar(DADO)
    await cair_antes_de_remover(con, vincular_p1)
    await gravar_na_origem(pool, chaves)
    with pytest.raises(ErroOperacional, match=RECUSA):
        await vincular_p1()
    assert await sem_login.obter("p1") == OUTRO


# Comandos simultâneos


@pytest.fixture
def de_bia(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves, Acesso(BIA, SESSAO))


async def test_vinculos_simultaneos_para_pessoas_diferentes_entregam_o_plano_a_uma_so(
    importar: Importar,
    pool: Pool,
    chaves: Chaves,
    de_ana: RepositorioPlanos,
    de_bia: RepositorioPlanos,
    sem_login: RepositorioPlanos,
) -> None:
    await importar(DADO)
    resultados = await asyncio.gather(*(vincular_plano(pool, chaves, email, "p1") for email in (EMAIL, EMAIL_BIA)))
    assert sorted(resultados) == ["plano_inexistente", "vinculado"]
    esperado = [DADO, None] if resultados[0] == "vinculado" else [None, DADO]
    assert [await de_ana.obter("p1"), await de_bia.obter("p1")] == esperado
    assert await sem_login.obter("p1") is None


# Como na operação: cada comando com o seu pool, com uma conexão presa na trava.
async def test_muitos_comandos_simultaneos_terminam(
    banco: str, importar: Importar, chaves: Chaves, pasta_de_chaves: Path
) -> None:
    ids = [f"p{n}" for n in range(8)]
    for plano_id in ids:
        await importar(com(id=plano_id))

    async def comando(plano_id: str) -> str:
        async with criar_pool(Config(banco, None, False, str(pasta_de_chaves))) as pool:
            return await vincular_plano(pool, chaves, EMAIL, plano_id)

    async with asyncio.timeout(30):
        assert await asyncio.gather(*map(comando, ids)) == ["vinculado"] * 8


async def test_importar_durante_o_vinculo_nao_devolve_o_plano_a_conta_sem_dono(
    importar: Importar,
    pool: Pool,
    chaves: Chaves,
    monkeypatch: pytest.MonkeyPatch,
    de_ana: RepositorioPlanos,
    sem_login: RepositorioPlanos,
) -> None:
    # A versão nova chega entre a cópia e a remoção: acompanha o plano.
    await importar(DADO)
    mais_nova = com(atualizadoEm=MAIS_NOVA, nome="Mais nova")
    with monkeypatch.context() as m:
        editar_no_meio(m, lambda: importar(mais_nova))
        assert await vincular_plano(pool, chaves, EMAIL, "p1") == "vinculado"
    assert (await de_ana.obter("p1"), await sem_login.listar()) == (mais_nova, [])

    # Sem ordem definida, a conta sem dono nunca fica com o plano.
    for n in range(10):
        dado = com(id=f"corrida-{n}")
        await importar(dado)
        r, _ = await asyncio.gather(
            vincular_plano(pool, chaves, EMAIL, dado.id), importar(dado.model_copy(update={"atualizadoEm": MAIS_NOVA}))
        )
        assert r == "vinculado"
        assert await de_ana.obter(dado.id)
    assert await sem_login.listar() == []


# Queda, cancelamento (Ctrl+C) e recusa depois da cópia.
@pytest.mark.parametrize(
    ("etapa", "falha"),
    [
        ("copiar", ConnectionResetError("sigiloso")),
        ("_remover", asyncio.CancelledError()),
        ("_remover", ErroOperacional("x")),
    ],
    ids=["queda depois do commit da copia", "cancelamento", "recusa da remocao"],
)
async def test_falha_depois_da_copia_manda_repetir_com_o_mesmo_email_e_solta_a_trava(
    etapa: str,
    falha: BaseException,
    importar: Importar,
    vincular_p1: Vincular,
    con: Con,
    monkeypatch: pytest.MonkeyPatch,
    de_ana: RepositorioPlanos,
    sem_login: RepositorioPlanos,
) -> None:
    original = vincular.copiar

    async def cair(*argumentos: Any) -> None:
        if etapa == "copiar":
            await original(*argumentos)
        raise falha

    await importar(DADO)
    with monkeypatch.context() as m, pytest.raises(ErroOperacional, match=REPETIR) as erro:
        m.setattr(vincular, etapa, cair)
        await vincular_p1()
    assert "sigiloso" not in descrever(erro.value) and "exemplo.com" not in descrever(erro.value)
    assert await de_ana.obter("p1") == await sem_login.obter("p1") == DADO
    travas = "select count(*) from pg_locks where locktype = 'advisory' and database = (select oid from pg_database"
    assert await con.fetchval(f"{travas} where datname = current_database())") == 0
    assert await vincular_p1() == "vinculado"


async def test_falha_antes_da_copia_nao_manda_repetir(
    importar: Importar, vincular_p1: Vincular, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def recusada(*_: Any) -> None:
        return None

    await importar(DADO)
    monkeypatch.setattr(vincular, "copiar", recusada)
    with pytest.raises(ErroOperacional, match="^A cópia para a conta da pessoa foi recusada. Nada foi removido.$"):
        await vincular_p1()


async def test_entrada_em_equipe_durante_o_vinculo_leva_o_plano_a_ela(
    importar: Importar, vincular_p1: Vincular, pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    await importar(DADO)
    entrar = lambda: formar_equipe(con, pool, chaves, ANA)
    assert await mudar_durante(con, ANA, vincular_p1(), entrar) == "vinculado"
    assert await de_ana.obter("p1") == DADO
    await sair_da_equipe(con, ANA)
    assert await de_ana.listar() == []


async def test_saida_da_equipe_durante_o_vinculo_nao_diz_que_ele_parou_no_meio(
    importar: Importar, vincular_p1: Vincular, pool: Pool, chaves: Chaves, con: Con, sem_login: RepositorioPlanos
) -> None:
    await importar(DADO)
    await formar_equipe(con, pool, chaves, ANA)
    with pytest.raises(ErroOperacional, match="^A pessoa entrou ou saiu de uma equipe durante a cópia"):
        await mudar_durante(con, ANA, vincular_p1(), lambda: sair_da_equipe(con, ANA))
    assert await sem_login.obter("p1") == DADO
    assert await vincular_p1() == "vinculado"


async def test_entrada_em_equipe_durante_a_importacao_leva_o_plano_a_ela(
    importar: Importar, pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    entrar = lambda: formar_equipe(con, pool, chaves, ANA)
    assert await mudar_durante(con, ANA, importar(DADO, ANA), entrar) == Resultado(inseridos=1)
    assert await de_ana.obter("p1") == DADO


async def test_comando_vincula_e_explica_cada_recusa_sem_repetir_os_argumentos(
    banco: str,
    importar: Importar,
    de_ana: RepositorioPlanos,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    async def rodar(*argumentos: str) -> tuple[int, str, str]:
        codigo = await asyncio.to_thread(main, ["vincular", *argumentos])
        return codigo, *capsys.readouterr()

    async def recusa(*argumentos: str) -> str:
        codigo, saida, erro = await rodar(*argumentos)
        assert (codigo, saida) == (1, "") and erro.startswith("Vínculo não concluído: ")
        assert "exemplo.com" not in erro
        return erro

    monkeypatch.delenv("DATABASE_URL", raising=False)
    uso = (
        "Uso: `npm run db:vincular -- <e-mail> <id do plano>` "
        "(nos containers, `python -m criarce.operacao vincular <e-mail> <id do plano>`)"
    )
    for faltando in ((), (EMAIL,), ("", "p1")):
        assert uso in await recusa(*faltando)
    assert "DATABASE_URL não definida" in await recusa(EMAIL, "p1")
    monkeypatch.setenv("DATABASE_URL", banco)
    await importar(DADO)
    assert "Nenhum usuário com esse e-mail." in await recusa("p1", EMAIL)
    assert "Nenhum plano sem dono com esse id." in await recusa(EMAIL, "outro")
    assert await rodar(EMAIL, "p1") == (0, "Plano vinculado.\n", "")
    assert await de_ana.obter("p1") == DADO
    assert "já ter sido vinculado" in await recusa(EMAIL, "p1")
