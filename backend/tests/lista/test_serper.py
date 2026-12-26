import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest

from criarce.lista.serper import FalhaDaPesquisa, consultar

CHAVE = "chave-ficticia-do-serper"
SENSOR = {
    "title": "Sensor capacitivo de umidade do solo v1.2",
    "source": "Loja Exemplo",
    "link": "https://loja.example/sensor",
    "price": "R$ 18,90",
    "position": 1,
}


def responder(resposta: Callable[[httpx.Request], httpx.Response]) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(resposta))


async def ler(*achados: Any) -> list[Any]:
    async with responder(lambda _: httpx.Response(200, json={"shopping": list(achados)})) as http:
        return await consultar(http, CHAVE, "sensor umidade solo")


async def test_pede_ao_shopping_do_brasil_so_a_frase_de_busca() -> None:
    pedidos: list[httpx.Request] = []

    def resposta(pedido: httpx.Request) -> httpx.Response:
        pedidos.append(pedido)
        return httpx.Response(200, json={"shopping": [SENSOR]})

    async with responder(resposta) as http:
        ofertas = await consultar(http, CHAVE, "sensor umidade solo")
    [pedido] = pedidos
    assert (pedido.method, str(pedido.url)) == ("POST", "https://google.serper.dev/shopping")
    assert pedido.headers["x-api-key"] == CHAVE
    assert json.loads(pedido.content) == {"q": "sensor umidade solo", "gl": "br", "hl": "pt-br"}
    assert [o.model_dump() for o in ofertas] == [
        {
            "loja": "Loja Exemplo",
            "produto": "Sensor capacitivo de umidade do solo v1.2",
            "precoCentavos": 1890,
            "moeda": "BRL",
            "link": "https://loja.example/sensor",
        }
    ]


@pytest.mark.parametrize(
    ("preco", "centavos"),
    [
        ("R$ 18,90", 1890),
        ("R$\xa01.234,56", 123456),
        ("R$ 1.234", 123400),
        ("R$5,00", 500),
        ("R$ 1.234.567,89", 123456789),
        ("R$ 74,26 agora", 7426),
        ("R$ 1.299 agora", 129900),
    ],
)
async def test_le_o_preco_em_reais(preco: str, centavos: int) -> None:
    assert [o.precoCentavos for o in await ler({**SENSOR, "price": preco})] == [centavos]


@pytest.mark.parametrize(
    "mudanca",
    [
        {"price": "R$ 0,00"},
        {"price": "10x de R$ 18,90"},
        {"price": "R$ 18,90/mês"},
        {"price": "R$ 18,90 por mês"},
        {"price": "R$ 18,90 a R$ 30,00"},
        {"price": "US$ 18,90"},
        {"price": "$18.90"},
        {"price": "R$ 1,234.56"},
        {"price": "R$ 1.23"},
        {"price": "-R$ 18,90"},
        {"price": 18.9},
        {"price": None},
        {"link": "http://loja.example/sensor"},
        {"link": "/sensor"},
        {"link": None},
        {"source": ""},
        {"title": None},
    ],
    ids=str,
)
async def test_descarta_o_que_nao_e_uma_oferta_a_vista_em_reais_com_link_seguro(mudanca: dict[str, Any]) -> None:
    ofertas = await ler({**SENSOR, **mudanca}, "fora do formato", {**SENSOR, "source": "Outra Loja"})
    assert [o.loja for o in ofertas] == ["Outra Loja"]


def sem_rede(_: httpx.Request) -> httpx.Response:
    raise httpx.ConnectTimeout(f"tempo esgotado com {CHAVE}")


@pytest.mark.parametrize(
    ("resposta", "motivo"),
    [
        (lambda _: httpx.Response(401, json={"message": f"SIGILO {CHAVE}"}), "status 401"),
        (lambda _: httpx.Response(429, text="SIGILO"), "status 429"),
        (lambda _: httpx.Response(302, headers={"location": "https://outro.example"}), "status 302"),
        (sem_rede, "ConnectTimeout"),
        (lambda _: httpx.Response(200, text="<html>SIGILO</html>"), "JSONDecodeError"),
        (lambda _: httpx.Response(200, json=["SIGILO"]), "TypeError"),
        (lambda _: httpx.Response(200, json={"erro": "SIGILO"}), "KeyError"),
        (lambda _: httpx.Response(200, json={"shopping": "SIGILO"}), "formato inesperado"),
    ],
    ids=["401", "429", "desvio", "tempo", "html", "lista", "sem o campo", "campo trocado"],
)
async def test_falha_diz_so_o_status_ou_o_nome_do_erro(
    resposta: Callable[[httpx.Request], httpx.Response], motivo: str
) -> None:
    async with responder(resposta) as http:
        with pytest.raises(FalhaDaPesquisa) as erro:
            await consultar(http, CHAVE, "consulta SIGILO")
    assert str(erro.value) == motivo
    # Um registro com o rastro completo também não levaria a resposta.
    assert not erro.value.__context__ or erro.value.__suppress_context__
