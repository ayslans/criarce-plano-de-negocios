"""Fases concluídas, próximo passo e selos: `/api/jornada/avanco` e o registro pela equipe do CriarCE."""

import asyncio
from collections.abc import Collection
from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID

import pytest
from conftest import Cliente, Con, formar_equipe, tabela
from test_documentos import Equipe, avaliar, completo, dar_parecer, pedir_envio
from test_documentos import equipe as equipe  # noqa: PLC0414
from test_paridade import PASTA
from test_rotas_administracao import DESFEITA, FEITO, pedir
from test_rotas_administracao import rafael as rafael  # noqa: PLC0414

from criarce.banco import Pool
from criarce.documentos import DA_STARTUP
from criarce.equipes.repositorio import desfazer_equipe
from criarce.jornada.avanco import DocumentoNoAvanco, proximo_passo
from criarce.jornada.fases import FASES
from criarce.planos.schema import iso, ler_json
from criarce.seguranca.chaves import Chaves

AVANCO = "/api/jornada/avanco"
STARTUPS = "/api/administracao/startups"
VENCIDO = date(2026, 1, 15)
TODAS = range(1, 12)
DO_CRIARCE = [n for n in TODAS if n not in (2, 5)]


NOVO, ESCREVE, AVALIA, ACEITO = "nao-iniciado", "em-preenchimento", "em-avaliacao", "aceito"
CEDO, TARDE = date(2027, 1, 10), date(2027, 2, 10)


@pytest.mark.parametrize(
    ("situacoes", "concluidas", "esperado"),
    [
        ((NOVO, NOVO, NOVO), (), ("comecar", 2, "plano", None)),
        # O que já começou vem antes, e a ordem dos documentos desempata.
        ((NOVO, NOVO, ESCREVE), (), ("continuar", None, "levantamento", None)),
        ((ESCREVE, ESCREVE, NOVO), (1, 3), ("continuar", 2, "plano", None)),
        ((AVALIA, NOVO, NOVO), (), ("comecar", 5, "requisitos", None)),
        ((ACEITO, AVALIA, NOVO), (), ("comecar", None, "levantamento", None)),
        # Os ajustes vêm antes de tudo, pelo prazo. O vencido continua orientando.
        ((ESCREVE, TARDE, NOVO), (), ("parecer", 5, "requisitos", TARDE)),
        ((TARDE, CEDO, NOVO), (), ("parecer", 5, "requisitos", CEDO)),
        ((CEDO, CEDO, VENCIDO), (), ("parecer", None, "levantamento", VENCIDO)),
        ((AVALIA, CEDO, CEDO), (), ("parecer", 5, "requisitos", CEDO)),
        ((AVALIA, AVALIA, AVALIA), (), ("criarce", 1, None, None)),
        ((AVALIA, ACEITO, ACEITO), (1, 4), ("criarce", 3, None, None)),
        ((ACEITO, AVALIA, AVALIA), (1, 2, 3, 4), ("criarce", 6, None, None)),
        # Nada depende da startup nem do CriarCE: a fase 5 espera o próprio documento.
        ((ACEITO, AVALIA, ACEITO), [n for n in TODAS if n != 5], None),
        ((ACEITO, ACEITO, ACEITO), TODAS, None),
    ],
)
def test_proximo_passo(
    situacoes: tuple[Any, ...], concluidas: Collection[int], esperado: tuple[Any, ...] | None
) -> None:
    """Uma data no lugar da situação é o prazo dos ajustes."""
    documentos = [
        DocumentoNoAvanco(tipo, "ajustes", s) if isinstance(s, date) else DocumentoNoAvanco(tipo, s, None)
        for tipo, s in zip(DA_STARTUP, situacoes, strict=True)
    ]
    proximo = proximo_passo(documentos, concluidas)
    assert (proximo and (proximo.tipo, proximo.fase, proximo.documento, proximo.prazo)) == esperado


def test_fases_iguais_as_do_app() -> None:
    do_app: Any = ler_json((PASTA / "fases.json").read_bytes())
    assert do_app == [
        {"numero": f.numero, "titulo": f.titulo, "documento": f.documento, "nome": f.selo, "texto": f.conquista}
        for f in FASES
    ]


async def ler_avanco(cliente: Cliente) -> Any:
    status, corpo = await pedir(cliente, "GET", AVANCO)
    assert status == 200 and [f["numero"] for f in corpo["fases"]] == list(TODAS)
    # O selo acompanha a conclusão, sempre.
    assert all((f["concluidaEm"] is None) == (f["selo"] is None) for f in corpo["fases"])
    return corpo


def concluidas(avanco: Any) -> list[int]:
    return [f["numero"] for f in avanco["fases"] if f["concluidaEm"]]


async def mudar(cliente: Cliente, equipe_id: UUID, fase: object, acao: str = "concluir") -> tuple[int, Any]:
    return await pedir(cliente, "POST", f"{STARTUPS}/{equipe_id}/fases/{fase}/{acao}")


async def atos(con: Con) -> list[tuple[str, str]]:
    todos = [(a["action_name"], a["metadata"]) for a in await tabela(con, "audit.agent_action_log")]
    return [(nome, dados["fase"]) for nome, dados in todos if nome.startswith("fase.")]


async def test_o_aceite_conclui_so_a_fase_2_e_a_reabertura_a_retira(equipe: Equipe, con: Con) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]
    assert (await ler_avanco(ana))["proximo"] == {"tipo": "comecar", "fase": 2, "documento": "plano", "prazo": None}
    plano_id, versao = await completo(ana)
    assert (await ler_avanco(bia))["proximo"] == {
        "tipo": "continuar",
        "fase": 2,
        "documento": "plano",
        "prazo": None,
    }

    async def enviar() -> UUID:
        assert (await pedir_envio(ana, plano_id, versao)).status_code == 201
        envio: UUID = await con.fetchval("select id from entities.documento_envios order by ordem desc")
        return envio

    envio = await enviar()
    em_avaliacao = await ler_avanco(ana)
    assert concluidas(em_avaliacao) == []
    assert em_avaliacao["proximo"] == {"tipo": "comecar", "fase": 5, "documento": "requisitos", "prazo": None}

    await avaliar(con, envio, "aceito")
    aceito = await ler_avanco(bia)
    registrado = await con.fetchval("select registrado_em from entities.pareceres")
    selo = {"nome": "Problema e Cliente", "texto": "Teve o Plano de Negócios aceito pela mentoria."}
    assert concluidas(aceito) == [2]
    assert aceito["fases"][1] == {"numero": 2, "concluidaEm": iso(registrado.astimezone(UTC)), "selo": selo}

    await avaliar(con, envio, "ajustes")
    reaberto = await ler_avanco(ana)
    assert concluidas(reaberto) == []
    assert reaberto["proximo"] == {"tipo": "parecer", "fase": 2, "documento": "plano", "prazo": "2027-01-15"}
    await avaliar(con, await enviar(), "aceito")
    assert concluidas(await ler_avanco(ana)) == [2]


async def test_requisitos_concluem_a_fase_5_e_o_levantamento_nenhuma(equipe: Equipe) -> None:
    ana = equipe.ana[0]
    for tipo in ("requisitos", "levantamento"):
        assert (await pedir_envio(ana, *await completo(ana, tipo=tipo), tipo=tipo)).status_code == 201
    assert (await dar_parecer(equipe, "aceito", tipo="levantamento")).status_code == 201
    assert concluidas(await ler_avanco(ana)) == []
    assert (await dar_parecer(equipe, "aceito", tipo="requisitos")).status_code == 201
    aceito = await ler_avanco(ana)
    assert concluidas(aceito) == [5]
    assert aceito["fases"][4]["selo"] == {"nome": "Requisitos", "texto": "Registrou o que o produto precisa fazer."}
    assert (await dar_parecer(equipe, tipo="requisitos")).status_code == 201
    assert concluidas(await ler_avanco(ana)) == []


async def test_concluir_e_desfazer_repetidos_ou_juntos_contam_uma_vez(
    equipe: Equipe, rafael: Cliente, con: Con
) -> None:
    ana = equipe.ana[0]
    # O CriarCE conclui em qualquer ordem.
    assert await asyncio.gather(*(mudar(rafael, equipe.id, 3) for _ in range(3))) == [FEITO] * 3
    lido = await ler_avanco(ana)
    assert concluidas(lido) == [3]
    assert lido["fases"][2]["selo"]["nome"] == "Modelo de Negócio"
    assert abs(datetime.fromisoformat(lido["fases"][2]["concluidaEm"]) - datetime.now(UTC)).total_seconds() < 60

    assert await asyncio.gather(*(mudar(rafael, equipe.id, 3, "desfazer") for _ in range(3))) == [FEITO] * 3
    assert concluidas(await ler_avanco(ana)) == []
    # Desfazer o que nunca foi concluído também não muda nada.
    assert await mudar(rafael, equipe.id, 4, "desfazer") == FEITO
    assert await mudar(rafael, equipe.id, 3) == FEITO

    linhas = await con.fetch("select * from fase_conclusoes order by concluida_em")
    autor = await con.fetchval("select id from users where email = 'rafael@exemplo.com'")
    assert [(f["concluida_por"], f["desfeita_por"], f["desfeita_em"] is None) for f in linhas] == [
        (autor, autor, False),
        (autor, None, True),
    ]
    assert await atos(con) == [("fase.concluir", "3"), ("fase.desfazer", "3"), ("fase.concluir", "3")]


async def test_a_administracao_lista_as_fases_que_ela_conclui(equipe: Equipe, rafael: Cliente) -> None:
    assert await mudar(rafael, equipe.id, 1) == FEITO

    async def fases() -> Any:
        _, corpo = await pedir(rafael, "GET", STARTUPS)
        return corpo["startups"][0]["fases"]

    aberta = {"concluidaEm": None, "por": None}
    primeira, *outras = await fases()
    data = (await ler_avanco(equipe.ana[0]))["fases"][0]["concluidaEm"]
    assert primeira == {"numero": 1, "concluidaEm": data, "por": "rafael@exemplo.com"}
    assert outras == [{"numero": n, **aberta} for n in DO_CRIARCE[1:]]


@pytest.mark.parametrize("acao", ["concluir", "desfazer"])
async def test_recusas_do_registro(acao: str, equipe: Equipe, rafael: Cliente, con: Con) -> None:
    for fase, documento in ((2, "Plano de Negócios"), (5, "Documento de Requisitos")):
        por_documento = {"erro": f"O aceite do {documento} conclui esta fase.", "motivo": "fase_por_documento"}
        assert await mudar(rafael, equipe.id, fase, acao) == (409, por_documento)
    for fora in (0, 12, 10**20):
        assert await mudar(rafael, equipe.id, fora, acao) == (404, {"erro": "Fase não encontrada."})
    assert await mudar(rafael, equipe.id, "x", acao) == (400, {"erro": "Pedido inválido."})
    assert await mudar(rafael, UUID(int=1), 1, acao) == (404, {"erro": "Startup não encontrada."})
    await con.execute("update equipes set encerrada_em = now()")
    assert await mudar(rafael, equipe.id, 1, acao) == (409, DESFEITA)
    assert await con.fetch("select from fase_conclusoes") == [] and await atos(con) == []


async def test_a_conclusao_espera_o_fim_da_equipe_que_ja_comecou(equipe: Equipe, rafael: Cliente, con: Con) -> None:
    async with con.transaction():
        await con.execute("update equipes set encerrada_em = now()")
        pedido = asyncio.create_task(mudar(rafael, equipe.id, 1))
        # Sem a trava, o pedido leria a equipe ainda ativa e terminaria aqui.
        assert not (await asyncio.wait([pedido], timeout=0.5))[0]
    assert await pedido == (409, DESFEITA)
    assert await con.fetch("select from fase_conclusoes") == []


async def test_o_avanco_e_so_da_startup(equipe: Equipe) -> None:
    negado = (403, {"erro": "Sua conta não tem acesso a esta área."})
    assert await pedir(equipe.helena[0], "GET", AVANCO) == negado
    assert await pedir(Cliente(equipe.ana[0].http), "GET", AVANCO) == (401, {"erro": "Entre para continuar."})


async def test_a_equipe_nova_nao_herda_as_conclusoes_da_desfeita(
    equipe: Equipe, rafael: Cliente, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, acesso = equipe.ana
    plano_id, versao = await completo(ana)
    await pedir_envio(ana, plano_id, versao)
    await avaliar(con, await con.fetchval("select id from entities.documento_envios"), "aceito")
    await mudar(rafael, equipe.id, 1)
    assert concluidas(await ler_avanco(ana)) == [1, 2]

    await desfazer_equipe(pool, chaves, equipe.id)
    # Sem equipe, vale a própria conta, com o plano de volta ao preenchimento.
    sem_equipe = await ler_avanco(ana)
    assert concluidas(sem_equipe) == [] and sem_equipe["proximo"]["tipo"] == "continuar"
    await formar_equipe(con, pool, chaves, acesso.usuario_id, equipe.bia[1].usuario_id)
    assert concluidas(await ler_avanco(ana)) == []
    assert await con.fetchval("select count(*) from fase_conclusoes where desfeita_em is null") == 1
