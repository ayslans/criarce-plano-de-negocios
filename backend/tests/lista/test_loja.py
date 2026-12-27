import json
from typing import Any

import httpx
import pytest

from criarce.lista.loja import levar_a_loja, pagina_da_loja
from criarce.lista.pedido import Oferta

GOOGLE = "https://www.google.com/search?ibp=oshop&prds=1"


def oferta(loja: str, produto: str) -> Oferta:
    return Oferta(loja=loja, produto=produto, precoCentavos=1000, link=GOOGLE)


def achado(link: str, titulo: str) -> dict[str, Any]:
    return {"link": link, "title": titulo, "snippet": "Texto", "position": 1}


@pytest.mark.parametrize(
    ("loja", "produto", "achados", "esperado"),
    [
        (
            "Robô Exemplo",
            "Sensor Ultrassônico HC-SR04",
            [
                achado("https://www.roboexemplo.net/tutoriais/sensor", "Primeiros Passos com Sensor Ultrassônico"),
                achado("https://www.roboexemplo.net/hc-sr04?srsltid=abc&cor=azul", "HC-SR04 Sensor Ultrassônico"),
                achado("https://www.roboexemplo.net/suporte", "Suporte para Sensor Ultrassônico HC-SR04 e outros"),
            ],
            "https://www.roboexemplo.net/hc-sr04?cor=azul",
        ),
        # O Google corta o título, e o endereço traz o nome inteiro.
        (
            "Alfa.com.br - Vendedor",
            "Placa ESP32 WiFi Bluetooth Dual Core DevKitC 32 Expansão Type-C USB",
            [
                achado(
                    "https://alfa.com.br/Placa-ESP32-WiFi-Bluetooth-Dual-Core-DevKitC-32-Expansao-Type-C-USB",
                    "Placa ESP32 ...",
                )
            ],
            "https://alfa.com.br/Placa-ESP32-WiFi-Bluetooth-Dual-Core-DevKitC-32-Expansao-Type-C-USB",
        ),
        (
            "Beta Componentes Eletrônicos",
            "Diodo 1N4007",
            [achado("https://loja.betacomponentes.com.br/1n4007", "Diodo 1N4007")],
            "https://loja.betacomponentes.com.br/1n4007",
        ),
        (
            "Magalu",
            "Diodo 1N4007",
            [achado("https://www.magazineluiza.com.br/diodo-1n4007/p/1", "Diodo 1N4007")],
            "https://www.magazineluiza.com.br/diodo-1n4007/p/1",
        ),
    ],
)
def test_a_pagina_do_produto_no_site_da_loja(loja: str, produto: str, achados: list[Any], esperado: str) -> None:
    assert pagina_da_loja(oferta(loja, produto), achados) == esperado


@pytest.mark.parametrize(
    "achados",
    [
        [],
        None,
        ["texto", {}, {"link": 1, "title": None}],
        # Outra loja, com o mesmo produto.
        [achado("https://www.outra.com.br/diodo-1n4007", "Diodo Retificador 1N4007")],
        # O nome da loja em outro site.
        [achado("https://alfa.outra.com.br/diodo-1n4007", "Diodo Retificador 1N4007")],
        [achado("https://alfa-ofertas.com/diodo-1n4007", "Diodo Retificador 1N4007")],
        [achado("https://outra.com/alfa/diodo-1n4007", "Diodo Retificador 1N4007 Alfa")],
        # A mesma loja em outro país.
        [achado("https://alfa.ph/diodo-1n4007", "Diodo Retificador 1N4007")],
        [achado("https://www.alfa.com.mx/diodo-1n4007", "Diodo Retificador 1N4007")],
        # A loja certa, com outro produto ou sem conexão segura.
        [achado("https://www.alfa.com.br/ponte", "Ponte retificadora de 50 A com dissipador")],
        [achado("http://www.alfa.com.br/diodo-1n4007", "Diodo Retificador 1N4007")],
        [achado("https://[alfa/diodo", "Diodo Retificador 1N4007")],
    ],
)
def test_sem_a_pagina_da_loja_nao_ha_endereco(achados: Any) -> None:
    assert pagina_da_loja(oferta("Alfa", "Diodo Retificador 1N4007"), achados) is None


@pytest.mark.parametrize("titulo", ["Caixa 12un Diodo 1N4007", "10x Diodo 1N4007", "Diodo 1N4007 - 10 Peças"])
def test_a_embalagem_com_outra_quantidade_nao_e_o_mesmo_anuncio(titulo: str) -> None:
    achados = [achado("https://www.alfa.com.br/p/1", titulo)]
    assert pagina_da_loja(oferta("Alfa", "Diodo 1N4007"), achados) is None
    assert pagina_da_loja(oferta("Alfa", titulo), achados) == "https://www.alfa.com.br/p/1"


def test_a_amazon_dos_estados_unidos_nao_vale() -> None:
    achados = [achado("https://www.amazon.com/diodo-1n4007/dp/1", "Diodo 1N4007")]
    assert pagina_da_loja(oferta("Amazon", "Diodo 1N4007"), achados) is None
    achados.append(achado("https://www.amazon.com.br/diodo-1n4007/dp/1", "Diodo 1N4007"))
    assert pagina_da_loja(oferta("Amazon.com.br - Seller", "Diodo 1N4007"), achados) == achados[1]["link"]


async def levar(resposta: httpx.Response | Exception) -> tuple[Oferta, list[httpx.Request]]:
    pedidos: list[httpx.Request] = []

    def responder(pedido: httpx.Request) -> httpx.Response:
        pedidos.append(pedido)
        if isinstance(resposta, Exception):
            raise resposta
        return resposta

    async with httpx.AsyncClient(transport=httpx.MockTransport(responder)) as http:
        return await levar_a_loja(http, "chave-ficticia", oferta("Alfa", "Diodo 1N4007")), pedidos


async def test_a_busca_leva_so_o_produto_e_a_loja_e_muda_so_o_link() -> None:
    pagina = "https://www.alfa.com.br/diodo-1n4007"
    levada, [pedido] = await levar(httpx.Response(200, json={"organic": [achado(pagina, "Diodo 1N4007")]}))
    assert levada == oferta("Alfa", "Diodo 1N4007").model_copy(update={"link": pagina})
    assert str(pedido.url) == "https://google.serper.dev/search"
    assert json.loads(pedido.content) == {"q": "Diodo 1N4007 Alfa", "gl": "br", "hl": "pt-br"}


@pytest.mark.parametrize(
    "resposta",
    [httpx.Response(500), httpx.Response(200, text="x"), httpx.Response(200, json={}), httpx.ConnectError("SIGILO")],
)
async def test_com_a_busca_em_falha_a_oferta_fica_com_o_link_do_google(resposta: Any) -> None:
    assert (await levar(resposta))[0].link == GOOGLE
