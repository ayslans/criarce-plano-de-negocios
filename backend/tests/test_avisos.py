"""O aviso por e-mail de parecer novo: a fila, as novas tentativas e o que o e-mail diz."""

import asyncio
import json
from collections.abc import AsyncIterator
from dataclasses import replace
from typing import Any
from uuid import UUID

import httpx
import pytest
from conftest import Cliente, Con, Externo, Subir, app_de, sair_da_equipe
from lista.test_lista import enviar, gravar, item
from lista.test_pesquisa import BUSCA, _FakeLLM, _FakeSerper, achado
from lista.test_rota_precos import consentir, pesquisar, usar
from test_documentos import Equipe, completo, dar_parecer, editar, ler_do_mentor, pedir_envio
from test_documentos import equipe as equipe  # noqa: PLC0414

from criarce.banco import Pool
from criarce.config import ConfigLogin
from criarce.documentos.avisos import processar_um, vigiar

REMETENTE = "CriarCE <aviso@exemplo.com>"
FILA = "select status, attempts, last_error, published_at is not null as publicado from ledger.outbox_events"


@pytest.fixture
async def avisada(equipe: Equipe, subir: Subir) -> Equipe:
    """A mesma equipe, no app com o envio configurado."""
    http = await subir(RESEND_FROM=REMETENTE)

    def no_app(cliente: Cliente) -> Cliente:
        novo = Cliente(http)
        novo.headers = cliente.headers
        return novo

    ana, bia, helena = [(no_app(cliente), acesso) for cliente, acesso in (equipe.ana, equipe.bia, equipe.helena)]
    return replace(equipe, ana=ana, bia=bia, helena=helena)


@pytest.fixture
async def http(externo: Externo) -> AsyncIterator[httpx.AsyncClient]:
    async with httpx.AsyncClient(transport=httpx.MockTransport(externo)) as cliente:
        yield cliente


@pytest.fixture
def login(avisada: Equipe) -> ConfigLogin:
    config = app_de(avisada.ana[0]).state.config.login
    assert isinstance(config, ConfigLogin) and config.avisos
    return config


async def avaliar(equipe: Equipe, tipo: str = "plano") -> UUID:
    ana = equipe.ana[0]
    assert (await pedir_envio(ana, *await completo(ana, tipo=tipo), tipo=tipo)).status_code == 201
    r = await dar_parecer(equipe, tipo=tipo, orientacao="Segredo da enseada")
    assert r.status_code == 201
    return UUID(r.json()["pareceres"][0]["id"])


async def fila(con: Con) -> dict[str, Any]:
    linha = await con.fetchrow(FILA)
    assert linha
    return dict(linha)


async def vencer(con: Con) -> None:
    await con.execute("update ledger.outbox_events set next_retry_at = now()")


def enviados(externo: Externo) -> list[tuple[str, str]]:
    return [(json.loads(p.content)["to"], p.headers["idempotency-key"]) for p in externo.pedidos]


def recusado(nome: str, status: int = 422) -> httpx.Response:
    return httpx.Response(status, json={"name": nome, "message": "para ana@exemplo.com"})


async def test_cada_pessoa_da_equipe_recebe_um_aviso_sem_o_conteudo(
    avisada: Equipe,
    login: ConfigLogin,
    con: Con,
    pool: Pool,
    http: httpx.AsyncClient,
    externo: Externo,
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level("DEBUG")
    parecer = await avaliar(avisada)
    # O pedido do mentor não espera o Resend.
    assert externo.pedidos == []
    assert json.loads(await con.fetchval("select payload from ledger.outbox_events")) == {"parecer": str(parecer)}
    assert await processar_um(pool, http, login)
    assert not await processar_um(pool, http, login)
    evento = await con.fetchval("select event_id from ledger.outbox_events")
    assert sorted(enviados(externo)) == [
        (f"{nome}@exemplo.com", f"parecer/{evento}/{pessoa[1].usuario_id}")
        for nome, pessoa in (("ana", avisada.ana), ("bia", avisada.bia))
    ]
    corpo = externo.email
    assert (corpo["from"], corpo["subject"]) == (REMETENTE, "Há um parecer novo na Jornada Hard")
    assert "um parecer sobre o Plano de Negócios." in corpo["text"] and "http://localhost:3000/planos" in corpo["text"]
    for trecho in ("enseada", "ajustes", "Ajustes", "Helena", "Maré Clara", "Ana", "Bia", "2027", "2026"):
        assert trecho not in corpo["text"] + corpo["html"] + corpo["subject"], trecho
    assert await fila(con) == {"status": "published", "attempts": 1, "last_error": None, "publicado": True}
    assert "exemplo.com" not in caplog.text and "enseada" not in caplog.text


@pytest.mark.parametrize(
    ("tipo", "nome"), [("requisitos", "Documento de Requisitos"), ("levantamento", "Levantamento Técnico")]
)
async def test_o_aviso_traz_o_nome_do_documento(
    tipo: str,
    nome: str,
    avisada: Equipe,
    login: ConfigLogin,
    pool: Pool,
    http: httpx.AsyncClient,
    externo: Externo,
) -> None:
    await avaliar(avisada, tipo)
    assert await processar_um(pool, http, login)
    assert externo.email["text"].startswith(f"A sua equipe recebeu um parecer sobre o {nome}.")


async def test_cada_pessoa_recebe_um_aviso_da_lista_sem_item_mentor_nem_startup(
    avisada: Equipe, login: ConfigLogin, con: Con, pool: Pool, http: httpx.AsyncClient, externo: Externo
) -> None:
    from lista.test_lista import CHAVE, gravar, item, recebida
    from lista.test_lista import enviar as enviar_lista

    await gravar(avisada, None, item("Sonda da enseada"))
    # O rascunho não avisa ninguém, e repetir o envio não repete o aviso.
    assert await con.fetchval("select count(*) from ledger.outbox_events") == 0
    for _ in range(2):
        assert (await enviar_lista(avisada, 1, CHAVE)).status_code == 201
    evento = await con.fetchrow("select event_id, event_type, payload from ledger.outbox_events")
    assert evento and (evento["event_type"], json.loads(evento["payload"])) == ("lista.enviada", {"lista": "2"})
    # O Resend fora do ar não desfaz o envio.
    externo.respostas = [httpx.ConnectError("sem rede"), httpx.ConnectError("sem rede")]
    assert await processar_um(pool, http, login)
    assert (await fila(con))["status"] == "pending" and len((await recebida(avisada))[1]) == 1
    await vencer(con)
    externo.pedidos.clear()
    assert await processar_um(pool, http, login)
    assert sorted(enviados(externo)) == [
        (f"{nome}@exemplo.com", f"lista/{evento['event_id']}/{pessoa[1].usuario_id}")
        for nome, pessoa in (("ana", avisada.ana), ("bia", avisada.bia))
    ]
    corpo = externo.email
    assert corpo["subject"] == "Há uma lista de compras nova na Jornada Hard"
    assert corpo["text"] == (
        "A sua equipe recebeu uma lista de compras. Ela está em Meus documentos.\n\nhttp://localhost:3000/planos"
    )
    for trecho in ("enseada", "Sonda", "Helena", "Maré Clara"):
        assert trecho not in corpo["html"], trecho


async def achados(con: Con, texto: str) -> list[str]:
    """As tabelas do banco em que o texto aparece, também dentro de uma coluna binária."""
    tabelas = await con.fetch(
        "select format('%I.%I', schemaname, tablename) as nome from pg_tables"
        " where schemaname not in ('pg_catalog', 'information_schema') order by 1"
    )
    busca = "select exists (select from {} t where strpos(t::text, $1) > 0 or strpos(t::text, $2) > 0)"
    return [t["nome"] for t in tabelas if await con.fetchval(busca.format(t["nome"]), texto, texto.encode().hex())]


async def test_nada_vaza(
    avisada: Equipe,
    login: ConfigLogin,
    con: Con,
    pool: Pool,
    http: httpx.AsyncClient,
    externo: Externo,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Depois do percurso, com recusas e falha do Resend, o texto do plano e o do parecer só existem cifrados."""
    do_plano, do_parecer = "marca-do-plano-7f3a", "marca-do-parecer-9c1e"
    caplog.set_level("DEBUG")
    ana = avisada.ana[0]
    plano_id, _ = await completo(ana)
    r = await ana.salvar(plano_id, "sumario", {"resumoNegocio": f"Boias {do_plano}"})
    versao = r.headers["plano-versao"]
    assert (await pedir_envio(ana, plano_id, versao)).status_code == 201
    assert (await ana.salvar(plano_id, "sumario", {"resumoNegocio": f"Tarde {do_plano}"})).status_code == 409
    assert (await dar_parecer(avisada, orientacao=do_parecer, prazo=None)).status_code == 400
    assert (await dar_parecer(avisada, orientacao=do_parecer)).status_code == 201
    assert (await dar_parecer(avisada, "aceito", orientacao=do_parecer)).status_code == 409
    assert (await pedir_envio(ana, plano_id, versao)).status_code == 201
    for resultado in ("aceito", "ajustes"):
        assert (await dar_parecer(avisada, resultado, orientacao=do_parecer)).status_code == 201
    assert do_plano in (await ana.abrir(plano_id)).text
    assert [p["orientacao"] for p in (await ler_do_mentor(avisada))["pareceres"]] == [do_parecer] * 3
    externo.respostas = [recusado("rate_limit_exceeded", 429)]
    while await processar_um(pool, http, login):
        pass
    await vencer(con)
    while await processar_um(pool, http, login):
        pass
    assert len(externo.pedidos) > 6
    emails = "".join(p.content.decode() for p in externo.pedidos)
    for marca in (do_plano, do_parecer):
        assert await achados(con, marca) == [], marca
        assert marca not in caplog.text + emails, marca
    # A busca encontra o que está em texto claro.
    assert await achados(con, "parecer.registrar") != []
    assert await achados(con, "Prado") == ["public.users"]


async def test_nada_vaza_dos_documentos_de_texto_nem_da_lista(
    avisada: Equipe,
    login: ConfigLogin,
    con: Con,
    pool: Pool,
    http: httpx.AsyncClient,
    externo: Externo,
    caplog: pytest.LogCaptureFixture,
) -> None:
    da_secao, do_item, da_oferta = "marca-da-secao-41bd", "marca-do-item-8e02", "marca-da-oferta-c65f"
    caplog.set_level("DEBUG")
    ana = avisada.ana[0]
    texto = await editar(ana, await completo(ana, tipo="requisitos"), da_secao, "requisitos")
    assert (await pedir_envio(ana, None, texto.json()["versao"], tipo="requisitos")).status_code == 201
    assert (await editar(ana, (None, texto.json()["versao"]), da_secao * 2, "requisitos")).status_code == 409
    assert (await dar_parecer(avisada, tipo="requisitos", orientacao=da_secao)).status_code == 201

    busca = {**BUSCA, "consultas": [do_item]}
    serper = _FakeSerper([achado("Alfa", 20, da_oferta)], httpx.Response(500, text=da_oferta))
    usar(avisada, _FakeLLM(busca, {"escolhidos": [0]}), serper)
    await consentir(avisada)
    sensor = item(do_item, especificacoes=do_item, referencia=do_item)
    assert (await gravar(avisada, None, sensor)).status_code == 200
    assert da_oferta in (await pesquisar(avisada, sensor["id"])).text
    assert (await pesquisar(avisada, sensor["id"])).status_code == 502
    assert (await gravar(avisada, 3, sensor, item(do_item))).status_code == 200
    assert (await gravar(avisada, 1, sensor)).status_code == 409
    assert (await enviar(avisada, 4)).status_code == 201
    assert (await enviar(avisada, 5)).status_code == 409

    externo.respostas = [recusado("rate_limit_exceeded", 429)]
    while await processar_um(pool, http, login):
        pass
    await vencer(con)
    while await processar_um(pool, http, login):
        pass
    emails = "".join(p.content.decode() for p in externo.pedidos)
    assert "parecer" in emails and "ista de " in emails
    for marca in (da_secao, do_item, da_oferta):
        assert await achados(con, marca) == [], marca
        assert marca not in caplog.text + emails, marca


async def test_duas_replicas_ao_mesmo_tempo_enviam_uma_vez(
    avisada: Equipe, login: ConfigLogin, pool: Pool, http: httpx.AsyncClient, externo: Externo
) -> None:
    await avaliar(avisada)
    assert sorted(await asyncio.gather(*(processar_um(pool, http, login) for _ in range(2)))) == [False, True]
    assert len(enviados(externo)) == 2


async def test_a_falha_de_uma_pessoa_repete_as_mesmas_chaves(
    avisada: Equipe, login: ConfigLogin, con: Con, pool: Pool, http: httpx.AsyncClient, externo: Externo
) -> None:
    await avaliar(avisada)
    externo.respostas = [httpx.Response(200, json={"id": "1"}), recusado("rate_limit_exceeded", 429)]
    assert await processar_um(pool, http, login)
    assert await fila(con) == {
        "status": "pending",
        "attempts": 1,
        "last_error": "rate_limit_exceeded",
        "publicado": False,
    }
    # Só volta depois do intervalo.
    assert not await processar_um(pool, http, login)
    await vencer(con)
    # A primeira pessoa trocou de endereço: a chave já usada recusa o texto diferente, e ela já foi avisada.
    externo.respostas = [recusado("invalid_idempotent_request", 409), httpx.Response(200, json={"id": "2"})]
    assert await processar_um(pool, http, login)
    primeira, segunda = enviados(externo)[:2], enviados(externo)[2:]
    assert primeira == segunda
    assert (await fila(con))["status"] == "published"


async def test_a_quinta_falha_encerra_com_o_codigo(
    avisada: Equipe, login: ConfigLogin, con: Con, pool: Pool, http: httpx.AsyncClient, externo: Externo
) -> None:
    await avaliar(avisada)
    esperas = []
    for tentativa in range(1, 6):
        assert (await fila(con))["status"] == "pending"
        externo.respostas = [httpx.ConnectError("sem rede"), recusado("validation_error")]
        assert await processar_um(pool, http, login)
        assert (await fila(con))["attempts"] == tentativa
        esperas.append(
            await con.fetchval("select round(extract(epoch from next_retry_at - now()) / 60) from ledger.outbox_events")
        )
        await vencer(con)
    assert [int(espera) for espera in esperas] == [2, 10, 60, 360, 10]
    assert await fila(con) == {
        "status": "dead_letter",
        "attempts": 5,
        "last_error": "validation_error",
        "publicado": False,
    }
    assert not await processar_um(pool, http, login)


@pytest.mark.parametrize(
    ("mudanca", "situacao", "erro", "pedidos"),
    [
        # A réplica parou depois de reservar: outra retoma.
        ("attempts = 1", "published", None, 2),
        ("attempts = 5", "dead_letter", "sem_resposta", 0),
        ("attempts = 5, last_error = 'validation_error'", "dead_letter", "validation_error", 0),
        # Perto de 24 horas, o Resend já não reconhece a chave repetida.
        ("attempts = 1, created_at = now() - interval '23 hours 1 minute'", "dead_letter", "sem_resposta", 0),
        # Nunca tentado, não há o que repetir.
        ("created_at = now() - interval '3 days'", "published", None, 2),
    ],
)
async def test_reserva_abandonada_e_prazo_da_chave(
    mudanca: str,
    situacao: str,
    erro: str | None,
    pedidos: int,
    avisada: Equipe,
    login: ConfigLogin,
    con: Con,
    pool: Pool,
    http: httpx.AsyncClient,
    externo: Externo,
) -> None:
    await avaliar(avisada)
    await con.execute(f"update ledger.outbox_events set {mudanca}")
    assert await processar_um(pool, http, login)
    linha = await fila(con)
    assert (linha["status"], linha["last_error"], len(externo.pedidos)) == (situacao, erro, pedidos)


async def test_quem_saiu_nao_recebe_e_equipe_vazia_encerra_o_aviso(
    avisada: Equipe, login: ConfigLogin, con: Con, pool: Pool, http: httpx.AsyncClient, externo: Externo
) -> None:
    await avaliar(avisada)
    await sair_da_equipe(con, avisada.bia[1].usuario_id)
    assert await processar_um(pool, http, login)
    assert [para for para, _ in enviados(externo)] == ["ana@exemplo.com"]
    await con.execute("update ledger.outbox_events set status = 'pending', next_retry_at = now()")
    await sair_da_equipe(con, avisada.ana[1].usuario_id)
    assert await processar_um(pool, http, login)
    assert len(externo.pedidos) == 1
    assert (await fila(con))["status"] == "published"


async def test_sem_remetente_nao_ha_evento(equipe: Equipe, con: Con) -> None:
    from lista.test_lista import enviar as enviar_lista
    from lista.test_lista import gravar, item

    await avaliar(equipe)
    await gravar(equipe, None, item())
    assert (await enviar_lista(equipe, 1)).status_code == 201
    assert await con.fetchval("select count(*) from ledger.outbox_events") == 0


async def test_repetir_o_parecer_nao_repete_o_aviso(avisada: Equipe, con: Con) -> None:
    assert (await pedir_envio(avisada.ana[0], *await completo(avisada.ana[0]))).status_code == 201
    envio = (await ler_do_mentor(avisada))["envioId"]
    for _ in range(2):
        assert (await dar_parecer(avisada, chave="chave-de-teste-0001", envioId=envio)).status_code == 201
    assert await con.fetchval("select count(*) from ledger.outbox_events") == 1


async def test_a_vigia_envia_e_segue_depois_de_uma_falha(
    avisada: Equipe,
    login: ConfigLogin,
    con: Con,
    pool: Pool,
    http: httpx.AsyncClient,
    externo: Externo,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    await avaliar(avisada)
    falhas = [RuntimeError("ana@exemplo.com")]

    async def falhar_uma_vez(*args: Any) -> bool:
        if falhas:
            raise falhas.pop()
        return await processar_um(*args)

    monkeypatch.setattr("criarce.documentos.avisos.processar_um", falhar_uma_vez)
    tarefa = asyncio.create_task(vigiar(pool, http, login, 0.01))
    async with asyncio.timeout(10):
        while (await fila(con))["status"] != "published":
            await asyncio.sleep(0.01)
    assert "Falha ao enviar os avisos" in caplog.text and "exemplo.com" not in caplog.text
    tarefa.cancel()
    with pytest.raises(asyncio.CancelledError):
        await tarefa
    assert len(externo.pedidos) == 2


async def test_so_o_app_com_envio_configurado_vigia_a_fila(subir: Subir) -> None:
    def vigias() -> list[str]:
        return [t.get_name() for t in asyncio.all_tasks() if t.get_name() == "avisos"]

    await subir()
    assert vigias() == []
    await subir(RESEND_FROM=REMETENTE)
    assert vigias() == ["avisos"]
