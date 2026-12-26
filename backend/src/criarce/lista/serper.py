"""Ofertas do Google Shopping, pela API do Serper."""

import re
from typing import Any, Literal

import httpx
from pydantic import ValidationError

from criarce.lista.pedido import Oferta

_URL = "https://google.serper.dev"
# Onde cada busca traz os resultados.
_LISTAS = {"shopping": "shopping", "search": "organic"}
_TEMPO_S = 10
# Só o valor à vista, em reais. O Google acrescenta "agora" ao preço em promoção. Parcela, mensalidade, faixa e outra
# moeda não cabem neste formato.
_PRECO = re.compile(r"R\$\s?([0-9]{1,3}(?:\.[0-9]{3}){0,2})(?:,([0-9]{2}))?(?: agora)?")


class FalhaDaPesquisa(Exception):
    """O Serper não respondeu como esperado. A mensagem traz só o status ou o nome do erro."""


async def consultar(http: httpx.AsyncClient, chave: str, consulta: str) -> list[Oferta]:
    """As ofertas válidas, na ordem recebida."""
    return [oferta for achado in await pedir(http, chave, "shopping", consulta) if (oferta := _ler(achado))]


async def pedir(http: httpx.AsyncClient, chave: str, busca: Literal["shopping", "search"], consulta: str) -> list[Any]:
    """Os resultados, na ordem recebida. Sem nova tentativa: cada consulta é paga."""
    corpo = {"q": consulta, "gl": "br", "hl": "pt-br"}
    try:
        resposta = await http.post(f"{_URL}/{busca}", headers={"X-API-KEY": chave}, json=corpo, timeout=_TEMPO_S)
    except httpx.HTTPError as erro:
        raise FalhaDaPesquisa(type(erro).__name__) from None
    if resposta.status_code != 200:
        raise FalhaDaPesquisa(f"status {resposta.status_code}")
    try:
        achados = resposta.json()[_LISTAS[busca]]
    except (ValueError, KeyError, TypeError) as erro:
        raise FalhaDaPesquisa(type(erro).__name__) from None
    if not isinstance(achados, list):
        raise FalhaDaPesquisa("formato inesperado")
    return achados


def _ler(achado: Any) -> Oferta | None:
    if not isinstance(achado, dict):
        return None
    preco = _PRECO.fullmatch(str(achado.get("price")).strip())
    if not preco:
        return None
    centavos = int(preco[1].replace(".", "")) * 100 + int(preco[2] or 0)
    dados = {"loja": achado.get("source"), "produto": achado.get("title"), "link": achado.get("link")}
    try:
        return Oferta.model_validate({**dados, "precoCentavos": centavos})
    except ValidationError:
        return None
