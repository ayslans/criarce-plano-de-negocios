"""A passagem dos documentos para a equipe, e a volta de quem sai."""

import asyncio
import json
from collections.abc import Iterable
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg
import pytest
from conftest import (
    Con,
    deixar_a_equipe,
    entrar_na_equipe,
    esperar_travas,
    formar_equipe,
    mudar_durante,
    sair_da_equipe,
    tabela,
)
from conftest import SemVersao as RepositorioPlanos

from criarce.banco import Pool, com_conta, url_do_app
from criarce.equipes import passagem, repositorio
from criarce.equipes.repositorio import Equipe, criar_equipe, desfazer_equipe, ler_equipe
from criarce.erros import Conflito, ContaDeOutroTipo, CopiaDivergente, IdempotenciaError
from criarce.jornada.repositorio import RepositorioJornada
from criarce.jornada.schema import Jornada
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import gravar_plano
from criarce.planos.schema import Plano, plano_padrao
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta, abrir_conta_pessoal, travar_participacao
from criarce.seguranca.envelope import abrir_json

ENTIDADES, VERSOES = "entities.entity_registry", "entities.entity_versions"
CHAVE, CHAVE2 = "chave-de-teste-0001", "chave-de-teste-0002"
ANA = Acesso(UUID("0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"), "a" * 64)
BIA = Acesso(UUID("1c9f6a52-6a0e-4c43-9a2c-0d9f1f0b7a22"), "b" * 64)
JORNADA = Jornada.model_validate(
    {
        "perfil": {
            "nome": "Caio Torres",
            "startup": "Maré Clara",
            "papel": "Coordenação",
            "cidade": "Fortaleza",
            "telefone": "",
            "maiorDeIdade": True,
        },
        "trilha": "tracao",
    }
)


@pytest.fixture(autouse=True)
async def pessoas(con: Con, pool: Pool, chaves: Chaves) -> None:
    for acesso, email in ((ANA, "ana@exemplo.com"), (BIA, "bia@exemplo.com")):
        await con.execute("insert into users (id, email) values ($1, $2)", acesso.usuario_id, email)
    await RepositorioJornada(pool, chaves, ANA).gravar(JORNADA)


@pytest.fixture
def de_ana(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves, ANA)


@pytest.fixture
def de_bia(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves, BIA)


async def editar(repo: RepositorioPlanos, plano_id: str, empresa: str, chave: str | None = None) -> Plano:
    return await repo.salvar_secao(plano_id, "capa", {"empresa": empresa}, chave)


async def planos(repo: RepositorioPlanos) -> dict[str, Plano | None]:
    return {p["id"]: await repo.obter(p["id"]) for p in await repo.listar()}


async def criar(pool: Pool, chaves: Chaves) -> Equipe:
    equipe, nova = await criar_equipe(pool, chaves, ANA)
    assert nova
    return equipe


async def registros(con: Con, conta: Conta) -> list[Any]:
    linhas = await con.fetch(
        f"select status, current_version from {ENTIDADES} where account_hash = $1 order by created_at, entity_id",
        conta.account_hash,
    )
    return [tuple(linha) for linha in linhas]


# Tudo o que a passagem pode tocar. As contas ficam fora: uma conta de equipe sem uso é inofensiva.
async def estado(con: Con) -> list[Any]:
    nomes: Iterable[str] = (
        *(ENTIDADES, VERSOES, "entities.jornadas", "ledger.transactions", "audit.agent_action_log"),
        *("equipes", "equipe_pessoas", "equipe_passagens", "convites"),
    )
    return [await con.fetch(f"select * from {nome} t order by t::text") for nome in nomes]


# Passagem


async def test_a_copia_tem_o_mesmo_conteudo_e_a_mesma_versao_e_nada_aparece_em_dobro(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    um, dois = await de_ana.criar("Um"), await de_ana.criar("Dois \ud800")
    await editar(de_ana, um.id, "Primeira")
    await de_ana.salvar_secao(dois.id, "avaliacoes", {"capa.empresa": "Ótimo"})
    await editar(de_ana, um.id, "Segunda")
    antes = await planos(de_ana)
    pessoal = await abrir_conta(pool, chaves, ANA)

    await criar(pool, chaves)

    equipe = await abrir_conta(pool, chaves, ANA)
    assert equipe.account_hash != pessoal.account_hash
    assert await planos(de_ana) == antes
    assert sorted(await registros(con, equipe)) == [("active", 2), ("active", 3)]
    assert sorted(await registros(con, pessoal)) == [("archived", 2), ("archived", 3)]
    # O histórico anterior fica na conta de origem. A equipe começa pela versão que recebeu.
    contagem = f"select account_hash, count(*) from {VERSOES} group by 1"
    assert dict(await con.fetch(contagem)) == {pessoal.account_hash: 5, equipe.account_hash: 2}
    assert await con.fetchval("select count(*) from equipe_passagens") == 2
    # A numeração continua de onde estava.
    await editar(de_ana, um.id, "Terceira")
    assert sorted(await registros(con, equipe)) == [("active", 2), ("active", 4)]


async def test_a_equipe_nasce_com_a_jornada_o_perfil_e_a_auditoria_so_com_identificadores(
    pool: Pool, chaves: Chaves, con: Con
) -> None:
    pessoal = await abrir_conta(pool, chaves, ANA)
    linha = "select * from entities.jornadas where account_hash = $1"
    antes = await con.fetchrow(linha, pessoal.account_hash)
    equipe = await criar(pool, chaves)

    lida = await RepositorioJornada(pool, chaves, ANA).ler()
    assert lida.jornada == JORNADA
    assert lida.equipe and lida.equipe.model_dump() == {
        "startup": "Maré Clara",
        "cidade": "Fortaleza",
        "trilha": "tracao",
    }
    conta = await abrir_conta(pool, chaves, ANA)
    assert conta.equipe_id == equipe.id
    da_equipe = await con.fetchrow(linha, conta.account_hash)
    assert da_equipe
    guardada = abrir_json(da_equipe["pii_envelope"], conta.dek, f"{conta.account_hash}|jornada")
    assert guardada == {"cidade": "Fortaleza", "trilha": "tracao"}
    assert await con.fetchrow(linha, pessoal.account_hash) == antes

    participacao = await con.fetchrow("select id, papel, perfil_envelope from equipe_pessoas")
    assert participacao and participacao["papel"] == "representante"
    perfil = abrir_json(participacao["perfil_envelope"], conta.dek, f"{conta.account_hash}|pessoa|{ANA.usuario_id}")
    assert perfil == {"nome": "Caio Torres", "papel": "Coordenação"}
    (ato,) = [a for a in await tabela(con, "audit.agent_action_log") if a["action_name"] == "equipe.criar"]
    assert (ato["account_hash"], ato["outcome"]) == (conta.account_hash, "executed")
    assert ato["metadata"] == {"equipe": str(equipe.id), "participacao": str(participacao["id"])}


async def test_falha_no_segundo_documento_nao_deixa_efeito(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, monkeypatch: pytest.MonkeyPatch
) -> None:
    for nome in ("Um", "Dois", "Três"):
        await de_ana.criar(nome)
    antes, documentos = await estado(con), await planos(de_ana)
    original, copias = passagem.receber_copia, 0

    async def cair_na_segunda(*argumentos: Any) -> UUID:
        nonlocal copias
        copias += 1
        if copias == 2:
            raise ConnectionResetError("queda")
        return await original(*argumentos)

    with monkeypatch.context() as m, pytest.raises(Exception, match="indisponível"):
        m.setattr(passagem, "receber_copia", cair_na_segunda)
        await criar_equipe(pool, chaves, ANA)
    assert copias == 2
    assert await estado(con) == antes
    # Repetir o pedido conclui.
    await criar(pool, chaves)
    assert await planos(de_ana) == documentos


@pytest.mark.parametrize("campo", ["current_version = new.current_version + 1", "pii_envelope = '\\x00'"])
async def test_copia_diferente_do_original_desfaz_tudo(
    campo: str, pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    await de_ana.criar("Um")
    antes = await estado(con)
    await con.execute(
        "create function public.estragar() returns trigger language plpgsql as"
        f" $$ begin new.{campo}; return new; end $$"
    )
    await con.execute(
        f"create trigger estragar before insert on {ENTIDADES} for each row execute function public.estragar()"
    )
    with pytest.raises(CopiaDivergente):
        await criar_equipe(pool, chaves, ANA)
    assert await estado(con) == antes


async def test_repetir_devolve_a_mesma_equipe_a_quem_participa_em_qualquer_papel(
    pool: Pool, chaves: Chaves, con: Con
) -> None:
    equipe = await criar(pool, chaves)
    await entrar_na_equipe(pool, chaves, equipe.id, BIA)
    antes = await estado(con)
    (da_ana, a), (da_bia, b) = [await criar_equipe(pool, chaves, acesso) for acesso in (ANA, BIA)]
    assert (da_ana.id, a, da_bia.id, b) == (equipe.id, False, equipe.id, False)
    assert (da_ana.representante, da_bia.representante) == (True, False)
    assert await estado(con) == antes


async def test_pedidos_simultaneos_criam_uma_so(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    plano = await de_ana.criar("Um")
    async with con.transaction():
        await repositorio.travar_pessoas(con, [ANA.usuario_id])
        pedidos = [asyncio.create_task(criar_equipe(pool, chaves, ANA)) for _ in range(3)]
        await esperar_travas(con, 3)
    respostas = await asyncio.wait_for(asyncio.gather(*pedidos), 10)
    assert sorted(nova for _, nova in respostas) == [False, False, True]
    assert len({equipe.id for equipe, _ in respostas}) == 1
    assert await con.fetchval("select count(*) from equipes") == 1
    assert await planos(de_ana) == {plano.id: plano}


async def test_sem_a_trava_o_indice_unico_ainda_impede_a_segunda_equipe(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, monkeypatch: pytest.MonkeyPatch
) -> None:
    plano = await de_ana.criar("Um")

    async def sem_trava(*_: Any) -> None:
        return None

    monkeypatch.setattr(repositorio, "travar_pessoas", sem_trava)
    respostas = await asyncio.wait_for(asyncio.gather(*(criar_equipe(pool, chaves, ANA) for _ in range(4))), 20)
    assert sorted(nova for _, nova in respostas) == [False, False, False, True]
    assert await con.fetchval("select count(*) from equipes") == 1
    assert await planos(de_ana) == {plano.id: plano}


async def test_a_gravacao_em_curso_termina_antes_e_vai_junto(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos
) -> None:
    plano = await de_ana.criar("Um")
    editado = plano.model_copy(update={"capa": plano.capa.model_copy(update={"empresa": "Em curso"})})
    conta = await abrir_conta(pool, chaves, ANA)
    async with com_conta(pool, conta.account_hash) as gravando:
        await travar_participacao(gravando, conta)
        await gravar_plano(gravando, conta, chaves, editado, 200)
        criacao = asyncio.create_task(criar_equipe(pool, chaves, ANA))
        await esperar_travas(con)
        assert not criacao.done()
    await asyncio.wait_for(criacao, 10)
    assert await planos(de_ana) == {plano.id: editado}


async def test_criar_e_desfazer_usam_uma_conexao_por_vez(
    url_app: str, pasta_de_chaves: Path, chaves: Chaves, de_ana: RepositorioPlanos
) -> None:
    plano = await de_ana.criar("Um")
    async with (
        asyncio.timeout(20),
        asyncpg.create_pool(url_do_app(url_app, pasta_de_chaves), min_size=0, max_size=1) as um,
    ):
        equipe, _ = await criar_equipe(um, chaves, ANA)
        assert await desfazer_equipe(um, chaves, equipe.id) == 0
    assert await planos(de_ana) == {plano.id: plano}


async def test_sem_perfil_ou_com_outro_tipo_de_conta_nao_ha_equipe(pool: Pool, chaves: Chaves, con: Con) -> None:
    with pytest.raises(Conflito) as erro:
        await criar_equipe(pool, chaves, BIA)
    assert erro.value.motivo == "sem_perfil"
    # O tipo que vale é o do banco, com a pessoa travada, e não o da sessão lida no começo do pedido.
    await con.execute("update users set tipo = 'mentor' where id = $1", ANA.usuario_id)
    with pytest.raises(ContaDeOutroTipo):
        await criar_equipe(pool, chaves, ANA)
    assert await con.fetchval("select count(*) from equipes") == 0


# Volta


async def test_a_saida_devolve_o_estado_do_dia_da_entrada_e_a_equipe_fica_com_o_seu(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, de_bia: RepositorioPlanos
) -> None:
    equipe = await criar(pool, chaves)
    trazido = await editar(de_bia, (await de_bia.criar("Da Bia")).id, "Na entrada")
    pessoal = await abrir_conta(pool, chaves, BIA)
    assert await entrar_na_equipe(pool, chaves, equipe.id, BIA) == 1
    na_equipe = await editar(de_ana, trazido.id, "Na equipe")
    assert await planos(de_bia) == {trazido.id: na_equipe}

    assert await deixar_a_equipe(pool, chaves, BIA) == 1
    assert await planos(de_bia) == {trazido.id: trazido}
    assert await planos(de_ana) == {trazido.id: na_equipe}
    assert await registros(con, pessoal) == [("active", 2)]


async def test_quem_sai_edita_e_volta_traz_um_documento_novo_e_mantem_o_da_equipe(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, de_bia: RepositorioPlanos
) -> None:
    equipe = await criar(pool, chaves)
    trazido = await de_bia.criar("Da Bia", CHAVE)
    await entrar_na_equipe(pool, chaves, equipe.id, BIA)
    na_equipe = await editar(de_ana, trazido.id, "Na equipe")
    await deixar_a_equipe(pool, chaves, BIA)
    base = await de_bia.base(trazido.id)
    fora = await de_bia.salvar_secao(trazido.id, "capa", {"empresa": "Fora"}, CHAVE2, base)

    assert await entrar_na_equipe(pool, chaves, equipe.id, BIA) == 1
    todos = await planos(de_ana)
    assert todos.pop(trazido.id) == na_equipe
    ((novo_id, novo),) = todos.items()
    assert novo == fora.model_copy(update={"id": novo_id}) and novo_id != trazido.id

    # A chave usada na conta pessoal leva ao documento que a pessoa trouxe agora, com o id que ele tem na equipe.
    assert await de_bia.criar("Da Bia", CHAVE) == trazido.model_copy(update={"id": novo_id})
    assert await editar(de_bia, trazido.id, "Fora", CHAVE2) == novo
    assert await planos(de_ana) == {trazido.id: na_equipe, novo_id: novo}

    # Só os originais desta participação voltam, e uma segunda chamada não muda nada.
    assert await deixar_a_equipe(pool, chaves, BIA) == 1
    assert await planos(de_bia) == {trazido.id: fora}
    pessoal = await abrir_conta_pessoal(pool, chaves, BIA)
    participacoes = [p["id"] for p in await con.fetch("select id from equipe_pessoas order by entrada_em")]
    async with com_conta(pool, pessoal.account_hash) as tx:
        assert [await passagem.devolver_originais(tx, pessoal, p) for p in participacoes] == [0, 0, 0]


async def test_a_devolucao_se_limita_aos_originais_da_participacao(
    pool: Pool, chaves: Chaves, con: Con, de_bia: RepositorioPlanos
) -> None:
    equipe = await criar(pool, chaves)
    primeiro = await de_bia.criar("Primeiro")
    await entrar_na_equipe(pool, chaves, equipe.id, BIA)
    primeira = await con.fetchval("select id from equipe_pessoas where usuario_id = $1", BIA.usuario_id)
    await deixar_a_equipe(pool, chaves, BIA)
    segundo = await de_bia.criar("Segundo")
    assert await entrar_na_equipe(pool, chaves, equipe.id, BIA) == 2
    pessoal = await abrir_conta_pessoal(pool, chaves, BIA)
    # O segundo só foi levado na participação atual. A transação do teste é desfeita.
    tx = con.transaction()
    await tx.start()
    assert await passagem.devolver_originais(con, pessoal, primeira) == 1
    await tx.rollback()
    assert await deixar_a_equipe(pool, chaves, BIA) == 2
    assert await planos(de_bia) == {primeiro.id: primeiro, segundo.id: segundo}


async def test_a_secao_gravada_durante_a_volta_a_equipe_vai_para_o_documento_que_a_pessoa_trouxe(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, de_bia: RepositorioPlanos
) -> None:
    equipe = await criar(pool, chaves)
    trazido = await de_bia.criar("Da Bia")
    await entrar_na_equipe(pool, chaves, equipe.id, BIA)
    na_equipe = await editar(de_ana, trazido.id, "Na equipe")
    await deixar_a_equipe(pool, chaves, BIA)
    pessoal, da_equipe = await abrir_conta(pool, chaves, BIA), await abrir_conta(pool, chaves, ANA)

    # Na conexão que já segura a trava da pessoa, a mesma sequência de `entrar_na_equipe`.
    async def voltar() -> None:
        participacao_id = await con.fetchval(
            "insert into equipe_pessoas (equipe_id, usuario_id, papel) values ($1, $2, 'integrante') returning id",
            equipe.id,
            BIA.usuario_id,
        )
        assert await passagem.levar_documentos(con, chaves, pessoal, da_equipe, participacao_id) == 1

    salvo = await mudar_durante(con, BIA.usuario_id, editar(de_bia, trazido.id, "Durante"), voltar)
    assert (salvo.id != trazido.id, salvo.capa.empresa) == (True, "Durante")
    assert await planos(de_ana) == {trazido.id: na_equipe, salvo.id: salvo}


async def test_dois_colegas_com_o_mesmo_id_de_plano_ficam_com_dois_documentos(
    pool: Pool, chaves: Chaves, de_ana: RepositorioPlanos, de_bia: RepositorioPlanos
) -> None:
    for acesso, nome in ((ANA, "Da Ana"), (BIA, "Da Bia")):
        conta = await abrir_conta(pool, chaves, acesso)
        async with com_conta(pool, conta.account_hash) as tx:
            await gravar_plano(tx, conta, chaves, plano_padrao(nome, "p1"), 201)
    equipe = await criar(pool, chaves)
    await entrar_na_equipe(pool, chaves, equipe.id, BIA)
    juntos = await planos(de_ana)
    assert len(juntos) == 2
    assert {p.nome: plano_id == "p1" for plano_id, p in juntos.items() if p} == {"Da Ana": True, "Da Bia": False}


# Reenvios


async def test_criacao_reenviada_depois_da_passagem_devolve_o_mesmo_plano(
    pool: Pool, chaves: Chaves, de_ana: RepositorioPlanos
) -> None:
    plano = await de_ana.criar("Padaria", CHAVE)
    equipe = await criar(pool, chaves)
    assert await de_ana.criar("Padaria", CHAVE) == plano
    assert await planos(de_ana) == {plano.id: plano}
    # Criado já na equipe, e reenviado depois que ela foi desfeita: a chave ficou na conta da equipe, e o id é o mesmo.
    outro = await de_ana.criar("Oficina", CHAVE2)
    editado = await editar(de_ana, outro.id, "Sol")
    await desfazer_equipe(pool, chaves, equipe.id)
    assert await de_ana.criar("Oficina", CHAVE2) == editado
    assert await planos(de_ana) == {plano.id: plano, outro.id: editado}


async def test_o_id_vem_da_pessoa_e_da_chave_e_nunca_substitui_outro_conteudo(
    pool: Pool, chaves: Chaves, con: Con, de_ana: RepositorioPlanos, de_bia: RepositorioPlanos
) -> None:
    da_ana, da_bia = await de_ana.criar("Padaria", CHAVE), await de_bia.criar("Padaria", CHAVE)
    assert da_ana.id != da_bia.id
    # Sem o registro da chave, como em outra conta, só o id diz que o plano já existe.
    await con.execute("truncate idempotency.keys cascade")
    versoes = await con.fetchval(f"select count(*) from {VERSOES}")
    assert await de_ana.criar("Padaria", CHAVE) == da_ana
    await con.execute("truncate idempotency.keys cascade")
    with pytest.raises(IdempotenciaError):
        await de_ana.criar("Outro nome", CHAVE)
    assert await planos(de_ana) == {da_ana.id: da_ana}
    assert await con.fetchval(f"select count(*) from {VERSOES}") == versoes


async def test_sem_participacao_a_leitura_da_equipe_e_nula(pool: Pool, chaves: Chaves, con: Con) -> None:
    assert await ler_equipe(pool, chaves, ANA) is None
    await formar_equipe(con, pool, chaves, ANA.usuario_id, BIA.usuario_id)
    equipe = await ler_equipe(pool, chaves, BIA)
    assert equipe and equipe.situacao == "formada"
    assert "ana@exemplo.com" in json.dumps(equipe.model_dump(mode="json"))
    await sair_da_equipe(con, BIA.usuario_id)
    assert await ler_equipe(pool, chaves, BIA) is None
    equipe = await ler_equipe(pool, chaves, ANA)
    assert equipe and [p.voce for p in equipe.pessoas] == [True]
