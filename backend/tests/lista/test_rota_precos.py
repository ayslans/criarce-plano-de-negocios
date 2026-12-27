"""A pesquisa de preços por rota: as duas camadas, a gravação de cada uma e o que a impede."""

import asyncio
import json
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import pytest
from conftest import Cliente, Con, Entrar, app_de
from openai import OpenAIError
from test_documentos import Equipe, recusa
from test_documentos import equipe as equipe  # noqa: PLC0414
from test_rotas_mentor import SEM_VINCULO, ler, mentorar

from criarce.banco import Pool
from criarce.lista import precos
from criarce.lista.precos import ServicoDePrecos
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta_da_equipe
from criarce.seguranca.envelope import abrir_json

from .test_lista import CHAVE, abrir, gravar, historico, item, recebida, url
from .test_pesquisa import BUSCA, _FakeLLM, _FakeSerper, achado

FALHOU = (502, {"erro": "Não foi possível pesquisar agora. A lista não foi alterada."})
UMA = {**BUSCA, "consultas": ["sensor umidade solo v1.2"]}
ESCOLHA = {"escolhidos": [0, 1]}
PAGINA = [achado("Beta", 20), achado("Alfa", 18)]


def usar(equipe: Equipe, llm: Any, serper: _FakeSerper) -> None:
    app = app_de(equipe.helena[0])
    app.state.precos = ServicoDePrecos(llm, "modelo-ficticio", "chave-ficticia")
    app.state.http = serper.http


async def assistente(c: Cliente, metodo: str = "GET", corpo: Any = None) -> tuple[int, Any]:
    r = await c.http.request(metodo, "/api/assistente", json=corpo, headers=c.headers)
    return r.status_code, r.json()


async def consentir(equipe: Equipe) -> None:
    assert await assistente(equipe.helena[0], "POST", {"versao": 2}) == (200, {"disponivel": True, "consentido": True})


async def pesquisar(equipe: Equipe, item_id: str, chave: str = "") -> httpx.Response:
    return await equipe.helena[0].gravar("POST", url(equipe, f"/itens/{item_id}/precos"), {}, chave)


# Interrompe a pesquisa em uma chamada à IA e faz outra coisa antes de responder.
class _LLMComPausa(_FakeLLM):
    def __init__(self, *respostas: Any, na: int, fazer: Callable[[], Awaitable[Any]]) -> None:
        super().__init__(*respostas)
        self._na, self._fazer = na, fazer

    async def _create(self, **kwargs: Any) -> Any:
        if len(self.pedidos) == self._na:
            await self._fazer()
        return await super()._create(**kwargs)


async def reservados(con: Con) -> int:
    return int(await con.fetchval("select count(*) from sugestoes_ia"))


async def guardada(con: Con, pool: Pool, chaves: Chaves, equipe: Equipe) -> list[tuple[int, str, Any]]:
    """Cada versão como está no banco, aberta com a chave da equipe."""
    conta = await abrir_conta_da_equipe(pool, chaves, equipe.id, None)
    linhas = await con.fetch("select numero, acao, envelope from entities.lista_versoes order by numero")
    return [
        (n, acao, abrir_json(envelope, conta.dek, f"lista|{conta.account_hash}|{n}")) for n, acao, envelope in linhas
    ]


async def test_o_percurso_grava_o_pedido_e_depois_os_precos(
    equipe: Equipe, con: Con, pool: Pool, chaves: Chaves
) -> None:
    llm, serper = _FakeLLM(UMA, ESCOLHA), _FakeSerper(PAGINA)
    usar(equipe, llm, serper)
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor, item("Placa"))
    r = await pesquisar(equipe, sensor["id"])
    assert r.status_code == 200 and r.json() == await abrir(equipe)
    lido, placa = r.json()["itens"]
    assert [(o["loja"], o["precoCentavos"]) for o in lido["ofertas"]] == [("Alfa", 1800), ("Beta", 2000)]
    assert (lido["pesquisadoEm"][-1], placa["pesquisadoEm"], placa["ofertas"]) == ("Z", None, [])
    # A startup não vê nada disso antes do envio.
    assert (await recebida(equipe))[1] == []

    versoes = await guardada(con, pool, chaves, equipe)
    assert [(n, acao) for n, acao, _ in versoes] == [(1, "itens"), (2, "pedido"), (3, "precos")]
    do_pedido, do_resultado = versoes[1][2]["itens"][0], versoes[2][2]["itens"][0]
    assert do_pedido["pedido"]["busca"] == UMA and do_pedido["resultado"] is None
    assert do_resultado["pedido"] == do_pedido["pedido"]
    assert do_resultado["pedido"]["informado"] == {campo: v for campo, v in sensor.items() if campo != "id"}
    assert (do_resultado["resultado"]["pedidoVersao"], do_resultado["resultado"]["situacao"]) == (2, "encontrado")
    assert await con.fetchval("select bloco from sugestoes_ia") == "precos"
    acoes = [(a["acao"], [m["tipo"] for m in a["mudancas"]]) for a in (await historico(equipe))["alteracoes"]]
    assert acoes[:2] == [("precos", ["oferta", "oferta"]), ("pedido", ["pedido"])]


async def test_pesquisar_de_novo_parte_do_mesmo_pedido(equipe: Equipe) -> None:
    llm, serper = _FakeLLM(UMA, ESCOLHA, ESCOLHA), _FakeSerper(PAGINA, [achado("Alfa", 15), achado("Beta", 20)])
    usar(equipe, llm, serper)
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor)
    for versao in (3, 4):
        assert (await pesquisar(equipe, sensor["id"])).json()["versao"] == versao
    assert (await historico(equipe))["alteracoes"][0]["mudancas"] == [
        {"tipo": "preco", "item": "Sensor", "campo": "Alfa", "antes": "R$ 18,00", "depois": "R$ 15,00"}
    ]
    assert len(llm.pedidos) == 3


async def test_sem_ofertas_nao_e_falha(equipe: Equipe) -> None:
    usar(equipe, _FakeLLM(UMA), _FakeSerper([]))
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor)
    lido = (await pesquisar(equipe, sensor["id"])).json()["itens"][0]
    assert lido["ofertas"] == [] and lido["pesquisadoEm"]


async def test_edicao_de_outro_item_durante_a_pesquisa(equipe: Equipe) -> None:
    sensor, placa = item(), item("Placa")

    async def editar() -> None:
        r = await gravar(equipe, 2, {**sensor, "quantidade": 7}, {**placa, "item": "Placa nova"})
        assert r.status_code == 200

    usar(equipe, _LLMComPausa(UMA, ESCOLHA, na=1, fazer=editar), _FakeSerper(PAGINA))
    await consentir(equipe)
    await gravar(equipe, None, sensor, placa)
    r = await pesquisar(equipe, sensor["id"])
    lido, outro = r.json()["itens"]
    assert (lido["quantidade"], len(lido["ofertas"]), outro["item"], r.json()["versao"]) == (7, 2, "Placa nova", 4)


@pytest.mark.parametrize("na", [0, 1])
@pytest.mark.parametrize("retirar", [True, False])
async def test_item_muda_durante_a_pesquisa(na: int, retirar: bool, equipe: Equipe) -> None:
    sensor = item()

    async def mudar() -> None:
        outros = [] if retirar else [{**sensor, "especificacoes": "Resistivo"}]
        assert (await gravar(equipe, 1 + na, *outros)).status_code == 200

    serper = _FakeSerper(PAGINA)
    usar(equipe, _LLMComPausa(UMA, ESCOLHA, na=na, fazer=mudar), serper)
    await consentir(equipe)
    await gravar(equipe, None, sensor)
    r = await pesquisar(equipe, sensor["id"])
    esperado = {"erro": "O item mudou durante a pesquisa. Pesquise de novo.", "motivo": "item_alterado"}
    assert (r.status_code, r.json()) == (409, esperado)
    assert [i["ofertas"] for i in (await abrir(equipe))["itens"]] == ([] if retirar else [[]])
    # Se a mudança vem antes da consulta, nenhuma é paga.
    assert len(serper.consultas) == na


async def test_a_mesma_chave_pesquisa_uma_vez(equipe: Equipe, con: Con) -> None:
    sensor = item()
    repetidas: list[httpx.Response] = []

    async def repetir() -> None:
        repetidas.append(await pesquisar(equipe, sensor["id"], CHAVE))

    llm, serper = _LLMComPausa(UMA, ESCOLHA, na=0, fazer=repetir), _FakeSerper(PAGINA)
    usar(equipe, llm, serper)
    await consentir(equipe)
    await gravar(equipe, None, sensor)
    primeira = await pesquisar(equipe, sensor["id"], CHAVE)
    assert primeira.status_code == 200
    assert [(r.status_code, r.headers["retry-after"]) for r in repetidas] == [(409, "5")]
    depois = await pesquisar(equipe, sensor["id"], CHAVE)
    assert (depois.status_code, depois.json()) == (200, primeira.json())
    assert (len(serper.consultas), len(llm.pedidos), await reservados(con)) == (1, 2, 1)


async def test_chave_abandonada_vira_pesquisa_interrompida(equipe: Equipe, con: Con) -> None:
    sensor = item()
    usar(equipe, _FakeLLM(UMA, ESCOLHA), _FakeSerper(httpx.Response(500), PAGINA))
    await consentir(equipe)
    await gravar(equipe, None, sensor)
    assert (await pesquisar(equipe, sensor["id"], CHAVE)).status_code == 502
    assert (await pesquisar(equipe, sensor["id"], CHAVE)).status_code == 409
    await con.execute("update sugestoes_ia set criado_em = criado_em - interval '61 seconds'")
    assert await recusa(pesquisar(equipe, sensor["id"], CHAVE)) == (409, "pesquisa_interrompida")
    assert (await pesquisar(equipe, sensor["id"])).status_code == 200


async def test_a_falha_da_segunda_camada_mantem_o_pedido(
    equipe: Equipe, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    caplog.set_level("DEBUG")
    sensor = item("Sensor sigiloso")
    llm, serper = _FakeLLM(UMA, ESCOLHA), _FakeSerper(httpx.Response(429, json={"message": "sigiloso"}), PAGINA)
    usar(equipe, llm, serper)
    await consentir(equipe)
    await gravar(equipe, None, sensor)
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == FALHOU
    assert (await abrir(equipe))["versao"] == 2
    assert "Pesquisa de preços falhou" in caplog.text and "igiloso" not in caplog.text
    assert (await pesquisar(equipe, sensor["id"])).json()["versao"] == 3
    # Um só pedido à IA na primeira camada.
    assert len(llm.pedidos) == 2

    async def lenta() -> None:
        await asyncio.sleep(5)

    monkeypatch.setattr(precos, "_TEMPO_TOTAL_S", 0.05)
    usar(equipe, _LLMComPausa(ESCOLHA, na=0, fazer=lenta), _FakeSerper(PAGINA))
    assert (await pesquisar(equipe, sensor["id"])).status_code == 502


@pytest.mark.parametrize("resposta", ["{nao", {**UMA, "consultas": []}])
async def test_resposta_da_ia_fora_do_formato_e_falha(resposta: Any, equipe: Equipe) -> None:
    serper = _FakeSerper()
    usar(equipe, _FakeLLM(resposta), serper)
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor)
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == FALHOU
    assert (await abrir(equipe))["versao"] == 1 and serper.consultas == []


async def test_erro_da_openai_e_falha(equipe: Equipe) -> None:
    async def falhar() -> None:
        raise OpenAIError("sem saldo")

    usar(equipe, _LLMComPausa(na=0, fazer=falhar), _FakeSerper())
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor)
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == FALHOU


async def test_o_que_impede_a_pesquisa_nao_faz_pedido_externo(equipe: Equipe, entrar: Entrar, con: Con) -> None:
    llm, serper = _FakeLLM(), _FakeSerper()
    helena = equipe.helena[0]
    sensor = item()
    await gravar(equipe, None, sensor)
    # Sem as chaves no servidor.
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == (404, {"erro": "Pesquisa indisponível."})
    assert await assistente(helena) == (200, {"disponivel": False, "consentido": False})
    assert (await assistente(helena, "POST", {"versao": 2}))[0] == 404

    usar(equipe, llm, serper)
    assert await assistente(helena) == (200, {"disponivel": True, "consentido": False})
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == (403, {"erro": "Autorize a pesquisa para continuar."})
    await consentir(equipe)
    for id_ in ("0" * 32, "x"):
        r = await pesquisar(equipe, id_)
        assert (r.status_code, r.json()) == (404, {"erro": "Item não encontrado."})
    assert await reservados(con) == 0

    igor = await mentorar(entrar, con, "igor@exemplo.com")
    endereco = url(equipe, f"/itens/{sensor['id']}/precos")
    r = await igor[0].gravar("POST", endereco, {})
    assert (r.status_code, r.json()) == (403, SEM_VINCULO)
    assert (await equipe.ana[0].gravar("POST", endereco, {})).status_code == 403

    await con.execute(
        "insert into sugestoes_ia (usuario_id, bloco) select $1, 'precos' from generate_series(1, 60)",
        equipe.helena[1].usuario_id,
    )
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == (
        429,
        {"erro": "Você chegou ao limite de pesquisas desta hora. Tente novamente mais tarde."},
    )
    assert 3500 < int(r.headers["retry-after"]) <= 3600
    await assistente(helena, "DELETE")
    assert (await pesquisar(equipe, sensor["id"])).status_code == 403
    assert (llm.pedidos, serper.consultas, (await abrir(equipe))["versao"]) == ([], [], 1)


async def test_sem_a_pesquisa_a_lista_segue(equipe: Equipe) -> None:
    await gravar(equipe, None, item())
    r = await equipe.helena[0].gravar("POST", url(equipe, "/envios"), {"versao": 1})
    assert r.status_code == 201


async def test_o_mentor_nao_pede_sugestoes_de_texto(equipe: Equipe) -> None:
    usar(equipe, _FakeLLM(), _FakeSerper())
    await consentir(equipe)
    for caminho in ("/api/plans/p1/sugestoes", "/api/documentos/requisitos/sugestoes"):
        r = await equipe.helena[0].gravar("POST", caminho, {})
        assert r.status_code == 403, caminho


async def test_sem_conexao_presa(equipe: Equipe) -> None:
    em_uso: list[int] = []

    async def medir() -> None:
        pool = app_de(equipe.helena[0]).state.pool
        em_uso.append(pool.get_size() - pool.get_idle_size())

    class Serper(_FakeSerper):
        def _responder(self, pedido: httpx.Request) -> httpx.Response:
            pool = app_de(equipe.helena[0]).state.pool
            em_uso.append(pool.get_size() - pool.get_idle_size())
            return super()._responder(pedido)

    usar(equipe, _LLMComPausa(UMA, na=0, fazer=medir), Serper([]))
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor)
    assert (await pesquisar(equipe, sensor["id"])).status_code == 200
    assert em_uso == [0, 0]


async def test_o_fim_do_vinculo_durante_a_pesquisa_impede_a_gravacao(equipe: Equipe, con: Con) -> None:
    async def encerrar() -> None:
        await con.execute("update vinculos set encerrado_em = now()")

    usar(equipe, _LLMComPausa(UMA, ESCOLHA, na=1, fazer=encerrar), _FakeSerper(PAGINA))
    await consentir(equipe)
    sensor = item()
    await gravar(equipe, None, sensor)
    r = await pesquisar(equipe, sensor["id"])
    assert (r.status_code, r.json()) == (403, SEM_VINCULO)
    assert await con.fetchval("select max(numero) from entities.lista_versoes") == 2
    assert (await ler(equipe.helena[0], url(equipe))).status_code == 403


async def test_a_openai_e_o_serper_recebem_so_o_permitido(equipe: Equipe) -> None:
    llm, serper = _FakeLLM(UMA, ESCOLHA), _FakeSerper(PAGINA)
    usar(equipe, llm, serper)
    await consentir(equipe)
    sensor = item(quantidade=4321, especificacoes="Até R$ 987,65")
    await gravar(equipe, None, sensor)
    assert (await pesquisar(equipe, sensor["id"])).status_code == 200
    enviado = json.dumps([p["messages"] for p in llm.pedidos], ensure_ascii=False)
    for trecho in ("4321", "987", "18,00", "1800", "Maré Clara", "Helena", "example", sensor["id"]):
        assert trecho not in enviado, trecho
    assert serper.consultas == UMA["consultas"]
    assert sorted(serper.buscas) == ["Sensor capacitivo Alfa", "Sensor capacitivo Beta"]
