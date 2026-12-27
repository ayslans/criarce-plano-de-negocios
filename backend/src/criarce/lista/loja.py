"""A página do produto no site da loja: o link do Google Shopping abre o Google."""

import re
import unicodedata
from itertools import accumulate
from typing import Any
from urllib.parse import unquote, urlsplit

import httpx
from pydantic import ValidationError

from criarce.lista.pedido import Oferta
from criarce.lista.serper import FalhaDaPesquisa, pedir

# Nos títulos que o Google corta, o endereço costuma trazer o nome inteiro. Vale o mais próximo dos dois.
_SEMELHANCA_MINIMA = 0.6
# Lojas que vendem em um endereço diferente do nome.
_SITES = {"magalu": "magazineluiza"}
# "loja.com.br" tem o nome antes de duas partes, e "loja.net", antes de uma.
_SEGUNDO_NIVEL = {"com", "net", "org", "ind", "eco", "art", "tec", "eng"}
# "10 peças", "12un" e "10x".
_QUANTIDADE = re.compile(r"\b([2-9]|[1-9][0-9]+) ?(?:x|un|und|unid|unidades|pecas|pcs|pc)\b")
_RASTREIO = re.compile(r"(?<=[?&])srsltid=[^&#]*&?")


async def levar_a_loja(http: httpx.AsyncClient, chave: str, oferta: Oferta) -> Oferta:
    """A oferta com o link da loja. Sem ele, ou com a busca em falha, a oferta como veio."""
    try:
        achados = await pedir(http, chave, "search", f"{oferta.produto} {oferta.loja}")
    except FalhaDaPesquisa:
        return oferta
    link = pagina_da_loja(oferta, achados)
    return oferta.model_copy(update={"link": link}) if link else oferta


def pagina_da_loja(oferta: Oferta, achados: Any) -> str | None:
    """O resultado do site da loja com o nome mais próximo do produto."""
    produto = _palavras(oferta.produto)
    # "10 74HC595" também informa a quantidade.
    quantidades = set(re.findall(r"[0-9]+", oferta.produto))
    melhor, link_do_melhor = _SEMELHANCA_MINIMA, None
    for achado in achados if isinstance(achados, list) else []:
        lido = _ler(oferta, achado)
        if not lido:
            continue
        link, titulo = lido
        embalagem = set(_QUANTIDADE.findall(" ".join(_em_ordem(f"{titulo} {urlsplit(link).path}"))))
        if embalagem - quantidades:
            continue
        semelhanca = max(_semelhanca(produto, _palavras(titulo)), _semelhanca(produto, _palavras(urlsplit(link).path)))
        if semelhanca > melhor or (semelhanca == melhor and link_do_melhor is None):
            melhor, link_do_melhor = semelhanca, link
    return link_do_melhor


def _ler(oferta: Oferta, achado: Any) -> tuple[str, str] | None:
    if not isinstance(achado, dict):
        return None
    link, titulo = achado.get("link"), achado.get("title")
    if not isinstance(link, str) or not isinstance(titulo, str):
        return None
    try:
        # As mesmas regras do link da oferta.
        limpo = Oferta.model_validate({**oferta.model_dump(), "link": _RASTREIO.sub("", link).rstrip("?&")}).link
    except ValidationError:
        return None
    return (limpo, titulo) if _e_da_loja(oferta.loja, urlsplit(limpo).hostname or "") else None


def _e_da_loja(loja: str, endereco: str) -> bool:
    partes = endereco.split(".")
    fim = 2 if len(partes) > 2 and partes[-2] in _SEGUNDO_NIVEL else 1
    # Em outro país, o preço e a entrega são outros.
    de_fora = len(partes[-1]) == 2 and partes[-1] != "br"
    if len(partes) <= fim or de_fora or ".".join(partes[-2:]) == "amazon.com":
        return False
    nome = partes[-fim - 1].replace("-", "")
    # "Beta Componentes Eletrônicos" vende em "betacomponentes".
    inicios = set(accumulate(_em_ordem(loja)))
    return nome in inicios | {_SITES[inicio] for inicio in inicios & _SITES.keys()}


def _em_ordem(texto: str) -> list[str]:
    sem_acento = unicodedata.normalize("NFKD", unquote(texto)).encode("ascii", "ignore").decode()
    return re.findall(r"[a-z0-9]+", sem_acento.lower())


def _palavras(texto: str) -> set[str]:
    return set(_em_ordem(texto))


def _semelhanca(a: set[str], b: set[str]) -> float:
    return 2 * len(a & b) / (len(a) + len(b)) if a and b else 0
