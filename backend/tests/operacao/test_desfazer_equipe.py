"""`desfazer_equipe`, o comando que a chama e o que os outros comandos fazem com quem passou por uma equipe."""

import asyncio
from collections.abc import Callable
from typing import Any
from uuid import UUID

import pytest
from conftest import ATUAL, Con, SemVersao, deixar_a_equipe, entrar_na_equipe, esperar_travas, participar, tabela

from criarce.banco import Pool, com_conta
from criarce.equipes import passagem
from criarce.equipes.repositorio import criar_equipe, desfazer_equipe
from criarce.erros import BancoIndisponivel, Conflito, ErroOperacional
from criarce.jornada.repositorio import RepositorioJornada
from criarce.jornada.schema import Jornada
from criarce.login.sessoes import Acesso
from criarce.operacao.__main__ import main
from criarce.operacao.copiar import Resultado
from criarce.operacao.importar import importar_planos
from criarce.operacao.legados import migrar_legados
from criarce.operacao.vincular import vincular_plano
from criarce.planos.repositorio import Base, gravar_plano
from criarce.planos.schema import Plano
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta, abrir_conta_pessoal, travar_pessoas

from .conftest import ANA, BIA, EMAIL, ENTIDADES, Legado, plano

pytestmark = pytest.mark.usefixtures("pessoas")

CAIO = UUID("2d0f6a52-6a0e-4c43-9a2c-0d9f1f0b7a33")
DE_ANA, DE_BIA, DE_CAIO = (Acesso(id_, letra * 64) for id_, letra in ((ANA, "a"), (BIA, "b"), (CAIO, "c")))
CHAVE = "chave-de-teste-0001"
RECUSA = "A conta é de mentor ou da equipe do CriarCE, e só contas de startup guardam documentos. Nada foi gravado."
DE_COLEGA = (
    "A equipe já tem um plano com este id, e ele não veio desta pessoa. Nada foi gravado, e o plano continua na origem."
)

type Repo = Callable[[Acesso], SemVersao]


def jornada(startup: str, cidade: str = "Fortaleza", trilha: str = "tracao", nome: str = "Caio Torres") -> Jornada:
    perfil = {"nome": nome, "startup": startup, "papel": "Coordenação", "cidade": cidade, "telefone": ""}
    return Jornada.model_validate({"perfil": {**perfil, "maiorDeIdade": True}, "trilha": trilha})


@pytest.fixture
def repo(pool: Pool, chaves: Chaves) -> Repo:
    return lambda acesso: SemVersao(pool, chaves, acesso)


@pytest.fixture
async def equipe_id(pool: Pool, chaves: Chaves, con: Con) -> UUID:
    """Ana é a representante. Quem mais entra traz os documentos com `entrar_na_equipe`."""
    await con.execute("insert into users (id, email) values ($1, 'caio@exemplo.com')", CAIO)
    await RepositorioJornada(pool, chaves, DE_ANA).gravar(jornada("Maré Clara"))
    return (await criar_equipe(pool, chaves, DE_ANA))[0].id


async def editar(repo: SemVersao, plano_id: str, empresa: str, base: Base | None = ATUAL) -> Plano:
    return await repo.salvar_secao(plano_id, "capa", {"empresa": empresa}, base=base)


async def planos(repo: SemVersao) -> dict[str, Plano | None]:
    return {p["id"]: await repo.obter(p["id"]) for p in await repo.listar()}


async def conta_de(con: Con, conta: str) -> list[Any]:
    nomes = (ENTIDADES, "entities.entity_versions", "entities.jornadas")
    return [await con.fetch(f"select * from {n} t where account_hash = $1 order by t::text", conta) for n in nomes]


async def test_cada_pessoa_recebe_o_texto_escrito_depois_da_passagem(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con
) -> None:
    da_bia, intocado = await repo(DE_BIA).criar("Da Bia"), await repo(DE_BIA).criar("Intocado")
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    criado_na_equipe = await repo(DE_BIA).criar("Da equipe")
    # Editado por outra pessoa: continua a ser de quem trouxe.
    editado = await editar(repo(DE_ANA), da_bia.id, "Depois da passagem")
    da_equipe = await abrir_conta(pool, chaves, DE_ANA)

    assert await desfazer_equipe(pool, chaves, equipe_id) == 1

    assert await planos(repo(DE_BIA)) == {da_bia.id: editado, intocado.id: intocado}
    assert await planos(repo(DE_ANA)) == {criado_na_equipe.id: criado_na_equipe}
    for acesso in (DE_ANA, DE_BIA):
        assert (await abrir_conta(pool, chaves, acesso)).equipe_id is None
    na_equipe = await con.fetch(f"select status from {ENTIDADES} where account_hash = $1", da_equipe.account_hash)
    assert [linha["status"] for linha in na_equipe] == ["archived"] * 3
    assert await con.fetchval("select encerrada_em is not null from equipes")
    assert await con.fetchval("select count(*) from equipe_pessoas where saida_em is null") == 0
    (ato,) = [a for a in await tabela(con, "audit.agent_action_log") if a["action_name"] == "equipe.desfazer"]
    assert (ato["account_hash"], ato["metadata"]) == (da_equipe.account_hash, {"equipe": str(equipe_id)})
    # Repetir não muda nada.
    antes = await tabela(con, ENTIDADES)
    assert await desfazer_equipe(pool, chaves, equipe_id) == 0
    assert await tabela(con, ENTIDADES) == antes


async def test_documento_de_quem_ja_saiu_vai_para_a_representante_e_nao_muda_na_conta_de_quem_saiu(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con
) -> None:
    trazido = await repo(DE_BIA).criar("Da Bia")
    await RepositorioJornada(pool, chaves, DE_BIA).gravar(jornada("Outra", nome="Bruna Reis"))
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    na_equipe = await editar(repo(DE_ANA), trazido.id, "Na equipe")
    await deixar_a_equipe(pool, chaves, DE_BIA)
    da_bia = (await abrir_conta(pool, chaves, DE_BIA)).account_hash
    antes = await conta_de(con, da_bia)

    assert await desfazer_equipe(pool, chaves, equipe_id) == 1
    ((novo_id, recebido),) = (await planos(repo(DE_ANA))).items()
    assert novo_id != trazido.id and recebido == na_equipe.model_copy(update={"id": novo_id})
    assert await planos(repo(DE_BIA)) == {trazido.id: trazido}
    assert await conta_de(con, da_bia) == antes


async def test_quem_saiu_e_voltou_recebe_os_dois_documentos_que_trouxe(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves
) -> None:
    trazido = await repo(DE_BIA).criar("Da Bia")
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    da_primeira = await editar(repo(DE_ANA), trazido.id, "Primeira vez")
    await deixar_a_equipe(pool, chaves, DE_BIA)
    base = await repo(DE_BIA).base(trazido.id)
    fora = await repo(DE_BIA).salvar_secao(trazido.id, "capa", {"empresa": "Fora"}, base=base)
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)

    # Nenhum fica sem dono presente. O original recebe a cópia da participação atual, e a outra ganha id novo.
    assert await desfazer_equipe(pool, chaves, equipe_id) == 0
    assert await planos(repo(DE_ANA)) == {}
    dela = await planos(repo(DE_BIA))
    assert dela.pop(trazido.id) == fora
    ((novo_id, outro),) = dela.items()
    assert outro == da_primeira.model_copy(update={"id": novo_id})


async def test_quem_continua_na_equipe_recebe_a_copia_anterior_com_o_id_dela_quando_esta_livre(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves
) -> None:
    # O `p1` da equipe é de Ana: o de Bia entra com outro id, que ninguém usa na conta dela.
    for acesso in (DE_ANA, DE_BIA):
        conta = await abrir_conta(pool, chaves, acesso)
        async with com_conta(pool, conta.account_hash) as tx:
            await gravar_plano(tx, conta, chaves, plano("p1", str(acesso.usuario_id)), 201)
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    ((copia_id, copia),) = [(i, p) for i, p in (await planos(repo(DE_BIA))).items() if i != "p1"]
    await deixar_a_equipe(pool, chaves, DE_BIA)
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)

    # O `p1` de Ana, gravado já na equipe, é o único sem dono presente.
    assert await desfazer_equipe(pool, chaves, equipe_id) == 1
    assert await planos(repo(DE_BIA)) == {"p1": plano("p1", str(BIA)), copia_id: copia}


async def test_o_que_veio_de_outra_pessoa_chega_a_representante_sempre_com_id_novo(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves
) -> None:
    async def gravar(acesso: Acesso, *documentos: Plano) -> None:
        conta = await abrir_conta_pessoal(pool, chaves, acesso)
        async with com_conta(pool, conta.account_hash) as tx:
            for documento in documentos:
                await gravar_plano(tx, conta, chaves, documento, 201)

    # O primeiro a entrar fica com o id na equipe, e Ana chega depois com o mesmo.
    assert await desfazer_equipe(pool, chaves, equipe_id) == 0
    await gravar(DE_ANA, plano("p1", "De Ana"))
    await gravar(DE_BIA, plano("p1", "De Bia"), plano("p2", "Só de Bia"))
    nova = (await criar_equipe(pool, chaves, DE_ANA))[0].id
    await entrar_na_equipe(pool, chaves, nova, DE_BIA)
    await deixar_a_equipe(pool, chaves, DE_BIA)
    assert await desfazer_equipe(pool, chaves, nova) == 2
    empresas = {plano_id: p.capa.empresa for plano_id, p in (await planos(repo(DE_ANA))).items() if p}
    assert empresas.pop("p1") == "De Ana" and "p2" not in empresas
    assert sorted(empresas.values()) == ["De Bia", "Só de Bia"]


async def test_a_jornada_atual_volta_com_a_representante_e_os_convites_pendentes_terminam(
    equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con
) -> None:
    de_ana, de_bia = (RepositorioJornada(pool, chaves, acesso) for acesso in (DE_ANA, DE_BIA))
    propria = jornada("Da Bia", "Sobral", "ideacao", "Bruna Reis")
    await de_bia.gravar(propria)
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    await de_bia.gravar(jornada("Maré Nova", "Crato", "ideacao", "Bruna R."))
    await con.execute(
        "insert into convites (email, tipo, equipe_id, token_hash, criado_por, expira_em, aceito_em) values"
        " ('a@exemplo.com', 'equipe', $1, 'a', $2, now() + interval '1 day', null),"
        " ('b@exemplo.com', 'equipe', $1, 'b', $2, now() + interval '1 day', now()),"
        " ('c@exemplo.com', 'mentor', null, 'c', $2, now() + interval '1 day', null)",
        equipe_id,
        ANA,
    )

    await desfazer_equipe(pool, chaves, equipe_id)

    da_ana, da_bia = await de_ana.ler(), await de_bia.ler()
    assert (da_ana.equipe, da_bia.equipe) == (None, None)
    assert da_ana.jornada == jornada("Maré Nova", "Crato", "ideacao")
    assert da_bia.jornada == jornada("Da Bia", "Sobral", "ideacao", "Bruna R.")
    cancelados = await con.fetch("select token_hash from convites where cancelado_em is not null")
    assert [c["token_hash"] for c in cancelados] == ["a"]


async def test_depois_de_desfeita_a_pessoa_cria_outra_equipe_com_os_mesmos_documentos(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves
) -> None:
    documento = await repo(DE_ANA).criar("Da equipe")
    for volta in range(2):
        await desfazer_equipe(pool, chaves, equipe_id)
        assert await planos(repo(DE_ANA)) == {documento.id: documento}
        nova, criada = await criar_equipe(pool, chaves, DE_ANA)
        assert criada and nova.id != equipe_id
        assert await planos(repo(DE_ANA)) == {documento.id: documento}
        relida = await repo(DE_ANA).base(documento.id)
        documento = await editar(repo(DE_ANA), documento.id, f"Volta {volta}", relida)
        equipe_id = nova.id


@pytest.mark.parametrize("etapa", ["atualizar_original", "receber_copia"])
async def test_falha_no_meio_nao_deixa_efeito(
    etapa: str, repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con, monkeypatch: pytest.MonkeyPatch
) -> None:
    await repo(DE_BIA).criar("Da Bia")
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    await repo(DE_ANA).criar("Da equipe")
    nomes = (ENTIDADES, "entities.entity_versions", "entities.jornadas", "equipes", "equipe_pessoas", "convites")
    estado = lambda: asyncio.gather(*(pool.fetch(f"select * from {n} t order by t::text") for n in nomes))
    antes = await estado()

    async def cair(*_: Any, **__: Any) -> None:
        raise ConnectionResetError("queda")

    with monkeypatch.context() as m, pytest.raises(BancoIndisponivel):
        m.setattr(passagem, etapa, cair)
        await desfazer_equipe(pool, chaves, equipe_id)
    assert await estado() == antes
    assert await desfazer_equipe(pool, chaves, equipe_id) == 1


async def test_quem_entra_enquanto_a_equipe_e_desfeita_tambem_recebe_o_que_trouxe(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con
) -> None:
    trazido = await repo(DE_BIA).criar("Da Bia")
    pessoal, da_equipe = await abrir_conta(pool, chaves, DE_BIA), await abrir_conta(pool, chaves, DE_ANA)
    async with asyncio.timeout(20):
        async with con.transaction():
            await con.execute("select from equipes where id = $1 for update", equipe_id)
            desfeita = asyncio.create_task(desfazer_equipe(pool, chaves, equipe_id))
            # Já abriu as contas de quem participava, e espera a linha da equipe.
            while not await con.fetchval(
                "select count(*) from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"
            ):
                await asyncio.sleep(0.02)
            await travar_pessoas(con, [BIA])
            await participar(con, equipe_id, BIA)
            participacao_id = await con.fetchval("select id from equipe_pessoas where usuario_id = $1", BIA)
            await passagem.levar_documentos(con, chaves, pessoal, da_equipe, participacao_id)
        assert await desfeita == 0
    assert await planos(repo(DE_BIA)) == {trazido.id: trazido}
    assert await con.fetchval("select count(*) from equipe_pessoas where saida_em is null") == 0


async def test_a_gravacao_simultanea_vai_junto_ou_e_recusada(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con
) -> None:
    documento = await repo(DE_BIA).criar("Da Bia")
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    async with con.transaction():
        await travar_pessoas(con, [ANA, BIA])
        desfeita = asyncio.create_task(desfazer_equipe(pool, chaves, equipe_id))
        await esperar_travas(con)
        gravacao = asyncio.create_task(editar(repo(DE_BIA), documento.id, "Ao mesmo tempo"))
        await esperar_travas(con, 2)
    resultado, sem_dono = await asyncio.wait_for(asyncio.gather(gravacao, desfeita, return_exceptions=True), 10)
    assert sem_dono == 0
    recusada = isinstance(resultado, Conflito) and resultado.motivo == "fora_da_equipe"
    assert recusada or isinstance(resultado, Plano)
    assert await planos(repo(DE_BIA)) == {documento.id: documento if recusada else resultado}


# Os outros comandos


async def test_migrar_e_importar_repetidos_nao_recriam_o_que_foi_para_a_equipe(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con, inserir_legado: Legado
) -> None:
    legado, arquivo = plano("legado", "Do banco antigo"), plano("arquivo", "Do arquivo")
    await inserir_legado(legado, BIA)

    async def obter(_: str) -> Plano:
        return arquivo

    async def repetir() -> list[Resultado]:
        return [await migrar_legados(pool, chaves), await importar_planos(pool, chaves, [arquivo.id], obter, BIA)]

    # Ana já tem, na equipe, um plano mais antigo com o mesmo id de um dos de Bia.
    mais_antigo = plano("arquivo", "De Ana", "2026-05-01T10:00:00.000Z")
    conta = await abrir_conta(pool, chaves, DE_ANA)
    async with com_conta(pool, conta.account_hash) as tx:
        await gravar_plano(tx, conta, chaves, mais_antigo, 201)

    assert await repetir() == [Resultado(inseridos=1)] * 2
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    na_equipe = await planos(repo(DE_BIA))
    assert len(na_equipe) == 3 and na_equipe["arquivo"] == mais_antigo

    ignorados = [Resultado(ignorados=1)] * 2
    for _ in range(2):
        assert await repetir() == ignorados
        assert await planos(repo(DE_BIA)) == na_equipe
    # Os originais continuam arquivados, sem um segundo registro.
    pessoal = await abrir_conta_pessoal(pool, chaves, DE_BIA)
    linhas = await con.fetch(f"select status from {ENTIDADES} where account_hash = $1", pessoal.account_hash)
    assert [linha["status"] for linha in linhas] == ["archived"] * 2

    await deixar_a_equipe(pool, chaves, DE_BIA)
    assert await repetir() == ignorados
    assert await planos(repo(DE_BIA)) == {legado.id: legado, arquivo.id: arquivo}


# Ana já tem `p1` na equipe, e Bia tem outro `p1`, ainda na origem dela.
@pytest.mark.parametrize("data", ["2026-05-01T10:00:00.000Z", "2026-05-02T10:00:00.123Z", "2026-05-03T10:00:00.000Z"])
@pytest.mark.parametrize("trazido", [True, False], ids=["trazido", "convertido na equipe"])
async def test_o_plano_de_um_colega_com_o_mesmo_id_nao_e_tocado_e_o_da_pessoa_conta_como_falha(
    trazido: bool,
    data: str,
    repo: Repo,
    equipe_id: UUID,
    pool: Pool,
    chaves: Chaves,
    con: Con,
    inserir_legado: Legado,
    sem_login: SemVersao,
) -> None:
    de_ana, de_bia = plano("p1", "De Ana"), plano("p1", "De Bia", data)

    async def importar(documento: Plano, usuario_id: UUID | None) -> Resultado:
        async def obter(_: str) -> Plano:
            return documento

        return await importar_planos(pool, chaves, [documento.id], obter, usuario_id)

    if trazido:
        await desfazer_equipe(pool, chaves, equipe_id)
    assert await importar(de_ana, ANA) == Resultado(inseridos=1)
    if trazido:
        equipe_id = (await criar_equipe(pool, chaves, DE_ANA))[0].id
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    await inserir_legado(de_bia, BIA)
    await importar(de_bia, None)
    antes = await tabela(con, "entities.entity_versions")

    falha = Resultado(falhas=[("p1", DE_COLEGA)])
    for _ in range(2):
        assert await migrar_legados(pool, chaves) == falha
        assert await importar(de_bia, BIA) == falha
        with pytest.raises(ErroOperacional, match=f"^{DE_COLEGA}$"):
            await vincular_plano(pool, chaves, "bia@exemplo.com", "p1")
    assert await tabela(con, "entities.entity_versions") == antes
    assert await planos(repo(DE_BIA)) == {"p1": de_ana}
    assert await planos(sem_login) == {"p1": de_bia}
    # O de Ana continua reconhecido como dela.
    assert await importar(de_ana, ANA) == Resultado(ignorados=1)

    # A saída do roteiro: com a equipe desfeita, o plano de Bia chega à conta dela.
    await desfazer_equipe(pool, chaves, equipe_id)
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=1)
    assert await planos(repo(DE_BIA)) == {"p1": de_bia}
    assert await planos(repo(DE_ANA)) == {"p1": de_ana}


# Ana é a representante, e o `p1` dela ficou na tabela antiga por causa do `p1` de Bia.
@pytest.mark.parametrize("data", ["2026-05-01T10:00:00.000Z", "2026-05-02T10:00:00.123Z", "2026-05-03T10:00:00.000Z"])
@pytest.mark.parametrize("caso", ["trazido por quem saiu", "trazido por quem ficou", "convertido na equipe"])
async def test_desfeita_a_equipe_o_plano_pendente_da_representante_nao_se_mistura_com_o_do_colega(
    caso: str,
    data: str,
    repo: Repo,
    equipe_id: UUID,
    pool: Pool,
    chaves: Chaves,
    con: Con,
    inserir_legado: Legado,
) -> None:
    async def obter(_: str) -> Plano:
        return plano("p1", "De Bia")

    async def importar() -> None:
        assert await importar_planos(pool, chaves, ["p1"], obter, BIA) == Resultado(inseridos=1)

    convertido = caso == "convertido na equipe"
    if not convertido:
        await importar()
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    if convertido:
        await importar()
    await inserir_legado(plano("p1", "De Ana", data), ANA)
    assert await migrar_legados(pool, chaves) == Resultado(falhas=[("p1", DE_COLEGA)])
    editado = await editar(repo(DE_ANA), "p1", "De Bia, editado")
    if caso == "trazido por quem saiu":
        await deixar_a_equipe(pool, chaves, DE_BIA)

    ficou = caso == "trazido por quem ficou"
    assert await desfazer_equipe(pool, chaves, equipe_id) == (0 if ficou else 1)
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=1)
    de_ana = await planos(repo(DE_ANA))
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
    assert await planos(repo(DE_ANA)) == de_ana

    assert de_ana.pop("p1") == plano("p1", "De Ana", data)
    if ficou:
        # Quem trouxe e continua na equipe recebe o texto atual com o id de origem.
        assert (de_ana, await planos(repo(DE_BIA))) == ({}, {"p1": editado})
        return
    ((novo_id, recebido),) = de_ana.items()
    assert recebido == editado.model_copy(update={"id": novo_id})


async def test_o_plano_da_representante_convertido_na_equipe_volta_a_ela_com_o_mesmo_id(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, inserir_legado: Legado
) -> None:
    await inserir_legado(plano("p1", "De Ana"), ANA)
    await migrar_legados(pool, chaves)
    editado = await editar(repo(DE_ANA), "p1", "Editado na equipe")
    assert await desfazer_equipe(pool, chaves, equipe_id) == 1
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
    assert await planos(repo(DE_ANA)) == {"p1": editado}


async def test_o_plano_convertido_na_equipe_continua_reconhecido_depois_da_edicao_de_um_colega(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, con: Con, inserir_legado: Legado
) -> None:
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    await inserir_legado(plano("p1", "Do banco antigo"), ANA)
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=1)
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
    editado = await editar(repo(DE_BIA), "p1", "Editado por Bia")

    # Uma data nova dá uma chave nova: só a origem registrada diz que o plano é de Ana.
    await con.execute("update planos set atualizado_em = '2026-05-03T10:00:00Z'")
    for _ in range(2):
        assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
        assert await planos(repo(DE_ANA)) == {"p1": editado}
    await con.execute("update planos set atualizado_em = '2099-01-01T00:00:00Z'")
    assert await migrar_legados(pool, chaves) == Resultado(atualizados=1)
    lido = await repo(DE_ANA).obter("p1")
    assert lido and lido.capa.empresa == "Do banco antigo"


async def test_o_plano_vinculado_na_equipe_e_reconhecido_pelos_outros_comandos(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, inserir_legado: Legado
) -> None:
    vinculado = plano("p1", "Sem dono")
    await inserir_legado(vinculado)
    await migrar_legados(pool, chaves)
    assert await vincular_plano(pool, chaves, EMAIL, "p1") == "vinculado"

    async def obter(_: str) -> Plano:
        return plano("p1", "Do arquivo", "2026-05-01T10:00:00.000Z")

    assert await importar_planos(pool, chaves, ["p1"], obter, ANA) == Resultado(ignorados=1)
    assert await planos(repo(DE_ANA)) == {"p1": vinculado}


async def test_original_arquivado_na_propria_conta_nao_e_recriado(
    repo: Repo, pool: Pool, chaves: Chaves, con: Con, inserir_legado: Legado
) -> None:
    await inserir_legado(plano("legado", "Do banco antigo"), BIA)
    await migrar_legados(pool, chaves)
    await con.execute(f"update {ENTIDADES} set status = 'archived'")
    # Mais novo que o arquivado: sem o registro da chave, só a situação do original impede a cópia.
    await con.execute("update planos set atualizado_em = '2026-06-01T00:00:00Z'")
    assert await migrar_legados(pool, chaves) == Resultado(ignorados=1)
    assert await planos(repo(DE_BIA)) == {}


async def test_plano_antigo_nao_convertido_vai_para_a_equipe(
    repo: Repo, equipe_id: UUID, pool: Pool, chaves: Chaves, inserir_legado: Legado
) -> None:
    legado = plano("legado", "Do banco antigo")
    await inserir_legado(legado, BIA)
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    assert await migrar_legados(pool, chaves) == Resultado(inseridos=1)
    assert await planos(repo(DE_ANA)) == {legado.id: legado}


async def test_dono_que_nao_e_startup_e_recusado_sem_interromper_os_demais(
    repo: Repo,
    pool: Pool,
    chaves: Chaves,
    con: Con,
    inserir_legado: Legado,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    banco: str,
) -> None:
    await inserir_legado(plano("a-de-ana", "Ana ME"), ANA)
    await inserir_legado(plano("b-de-bia", "Bia ME"), BIA)
    await inserir_legado(plano("c-sem-dono", "Sem dono"))
    await con.execute("update users set tipo = 'mentor' where id = $1", ANA)

    monkeypatch.setenv("DATABASE_URL", banco)
    assert await asyncio.to_thread(main, ["migrar"]) == 0
    saida, erro = capsys.readouterr()
    assert "2 inseridos, 0 atualizados, 0 ignorados, 1 com falha." in saida
    assert f"Falha no plano a-de-ana: {RECUSA}" in erro
    assert list(await planos(repo(DE_BIA))) == ["b-de-bia"]

    async def obter(plano_id: str) -> Plano:
        return plano(plano_id, "Do arquivo")

    assert await importar_planos(pool, chaves, ["x", "y"], obter, ANA) == Resultado(
        falhas=[("x", RECUSA), ("y", RECUSA)]
    )
    with pytest.raises(Exception, match=RECUSA):
        await vincular_plano(pool, chaves, EMAIL, "c-sem-dono")
    assert list(await planos(SemVersao(pool, chaves))) == ["c-sem-dono"]
    assert await planos(repo(DE_ANA)) == {}


async def test_comando_desfaz_pelo_email_de_qualquer_participante_sem_repeti_lo(
    repo: Repo,
    equipe_id: UUID,
    banco: str,
    pool: Pool,
    chaves: Chaves,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    async def rodar(*argumentos: str) -> tuple[int, str, str]:
        codigo = await asyncio.to_thread(main, ["desfazer-equipe", *argumentos])
        saida, erro = capsys.readouterr()
        assert "exemplo.com" not in saida + erro
        return codigo, saida, erro

    monkeypatch.setenv("DATABASE_URL", banco)
    codigo, _, erro = await rodar()
    assert (
        codigo == 1
        and (
            "Equipe não desfeita: Uso: `npm run db:desfazer-equipe -- <e-mail de qualquer participante>` "
            "(nos containers, `python -m criarce.operacao desfazer-equipe <e-mail de qualquer participante>`)"
        )
        in erro
    )
    codigo, _, erro = await rodar("ninguem@exemplo.com")
    assert codigo == 1 and "Nenhum usuário com esse e-mail." in erro
    codigo, _, erro = await rodar("bia@exemplo.com")
    assert codigo == 1 and "não participa de uma equipe" in erro

    trazido = await repo(DE_BIA).criar("Da Bia")
    await entrar_na_equipe(pool, chaves, equipe_id, DE_BIA)
    await repo(DE_BIA).criar("Da equipe", CHAVE)
    assert await rodar(" BIA@exemplo.com ") == (
        0,
        "Equipe desfeita. Documentos sem dono presente, entregues à representante: 1.\n",
        "",
    )
    assert await planos(repo(DE_BIA)) == {trazido.id: trazido}
    codigo, _, erro = await rodar("bia@exemplo.com")
    assert codigo == 1 and "não participa de uma equipe" in erro
