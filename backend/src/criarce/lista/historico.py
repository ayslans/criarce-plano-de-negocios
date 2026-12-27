"""O histórico de alterações da lista: calculado da comparação entre versões, e nunca gravado."""

from collections.abc import Iterator
from itertools import zip_longest
from typing import Literal

from pydantic import BaseModel

from criarce.lista.pedido import Informado
from criarce.lista.repositorio import Acao, ItemDaLista, Versao
from criarce.planos.schema import iso

POR_PAGINA = 20


class Mudanca(BaseModel):
    tipo: Literal["incluido", "retirado", "campo", "preco", "oferta", "pedido", "envio"]
    # Vazio no envio, que é da lista inteira: `depois` traz o total de itens.
    item: str
    # O campo do item ou, em `preco` e `oferta`, a loja.
    campo: str | None = None
    antes: str | None = None
    depois: str | None = None


class Alteracao(BaseModel):
    versao: int
    acao: Acao
    autoria: str
    data: str
    mudancas: list[Mudanca]


def montar(versoes: list[Versao]) -> list[Alteracao]:
    """De até uma página e mais uma versão, que só serve de comparação para a última."""
    return [
        Alteracao(
            versao=versao.numero,
            acao=versao.acao,
            autoria=versao.autoria,
            data=iso(versao.criada_em),
            mudancas=comparar(anterior, versao),
        )
        for versao, anterior in zip_longest(versoes[:POR_PAGINA], versoes[1 : POR_PAGINA + 1])
    ]


def comparar(antes: Versao | None, depois: Versao) -> list[Mudanca]:
    if depois.acao == "envio":
        return [Mudanca(tipo="envio", item="", depois=str(len(depois.itens)))]
    antigos = {item.id: item for item in antes.itens} if antes else {}
    ficaram = {item.id for item in depois.itens}
    return [
        *(m for item in depois.itens for m in _do_item(antigos.get(item.id), item)),
        *(Mudanca(tipo="retirado", item=item.item) for item in antigos.values() if item.id not in ficaram),
    ]


def _do_item(antes: ItemDaLista | None, depois: ItemDaLista) -> Iterator[Mudanca]:
    nome = depois.item
    if not antes:
        yield Mudanca(tipo="incluido", item=nome)
        return
    for campo in Informado.model_fields:
        velho, novo = str(getattr(antes, campo)), str(getattr(depois, campo))
        if velho != novo:
            yield Mudanca(tipo="campo", item=nome, campo=campo, antes=velho, depois=novo)
    if depois.pedido and depois.pedido != antes.pedido:
        yield Mudanca(tipo="pedido", item=nome, depois="; ".join(depois.pedido.busca.consultas))
    if depois.resultado != antes.resultado:
        das_ofertas = list(_das_ofertas(nome, _precos(antes), _precos(depois)))
        # Pesquisado de novo, com as mesmas ofertas ou nenhuma.
        yield from das_ofertas or [Mudanca(tipo="preco", item=nome)]


def _das_ofertas(nome: str, antes: dict[str, int], depois: dict[str, int]) -> Iterator[Mudanca]:
    for loja, novo in depois.items():
        velho = antes.get(loja)
        if velho is None:
            yield Mudanca(tipo="oferta", item=nome, campo=loja, depois=_reais(novo))
        elif velho != novo:
            yield Mudanca(tipo="preco", item=nome, campo=loja, antes=_reais(velho), depois=_reais(novo))
    for loja, velho in antes.items():
        if loja not in depois:
            yield Mudanca(tipo="oferta", item=nome, campo=loja, antes=_reais(velho))


def _precos(item: ItemDaLista) -> dict[str, int]:
    return {oferta.loja: oferta.precoCentavos for oferta in item.resultado.ofertas} if item.resultado else {}


def _reais(centavos: int) -> str:
    return "R$ " + f"{centavos / 100:,.2f}".translate(str.maketrans(",.", ".,"))
