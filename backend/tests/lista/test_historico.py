from datetime import UTC, datetime
from typing import Any

import pytest

from criarce.lista.historico import comparar
from criarce.lista.pedido import Busca, Informado, Oferta, PedidoDePesquisa, ResultadoDaPesquisa
from criarce.lista.repositorio import Acao, ItemDaLista, Versao

AGORA = datetime(2026, 12, 26, 14, 30, tzinfo=UTC)
ID = "a" * 32


def oferta(loja: str, centavos: int) -> Oferta:
    return Oferta(loja=loja, produto="Sensor", precoCentavos=centavos, link=f"https://{loja.lower()}.example/sensor")


def item(*ofertas: Oferta, dia: int = 26, pesquisado: bool = False, consulta: str = "", **campos: Any) -> ItemDaLista:
    informado = {"item": "Sensor", "quantidade": 4, "especificacoes": "", "referencia": "", **campos}
    return ItemDaLista(
        **{"id": ID, **informado},
        pedido=PedidoDePesquisa(
            itemId=ID,
            informado=Informado(**informado),
            busca=Busca(categoria="Sensores", atributos=[], consultas=[consulta], excluir=[]),
        )
        if consulta
        else None,
        resultado=ResultadoDaPesquisa(
            itemId=ID,
            pedidoVersao=1,
            pesquisadoEm=AGORA.replace(day=dia),
            consultas=["sensor"],
            situacao="encontrado" if ofertas else "sem_ofertas",
            ofertas=list(ofertas),
        )
        if ofertas or pesquisado
        else None,
    )


def versao(*itens: ItemDaLista, acao: Acao = "itens", numero: int = 1) -> Versao:
    return Versao(numero, acao, "Helena Prado", AGORA, list(itens))


@pytest.mark.parametrize(
    ("antes", "depois", "esperado"),
    [
        (None, versao(item()), [{"tipo": "incluido", "item": "Sensor"}]),
        (versao(item()), versao(), [{"tipo": "retirado", "item": "Sensor"}]),
        (
            versao(item()),
            versao(item(item="Sensor de luz", quantidade=5, especificacoes="3,3 V", referencia="v2")),
            [
                {"tipo": "campo", "item": "Sensor de luz", "campo": campo, "antes": antes, "depois": depois}
                for campo, antes, depois in (
                    ("item", "Sensor", "Sensor de luz"),
                    ("quantidade", "4", "5"),
                    ("especificacoes", "", "3,3 V"),
                    ("referencia", "", "v2"),
                )
            ],
        ),
        (
            versao(item()),
            versao(item(consulta="sensor v2"), acao="pedido"),
            [{"tipo": "pedido", "item": "Sensor", "depois": "sensor v2"}],
        ),
        (
            versao(item(oferta("Alfa", 1890), oferta("Beta", 2000))),
            versao(item(oferta("Alfa", 123456), oferta("Gama", 900), dia=27), acao="precos"),
            [
                {"tipo": "preco", "item": "Sensor", "campo": "Alfa", "antes": "R$ 18,90", "depois": "R$ 1.234,56"},
                {"tipo": "oferta", "item": "Sensor", "campo": "Gama", "depois": "R$ 9,00"},
                {"tipo": "oferta", "item": "Sensor", "campo": "Beta", "antes": "R$ 20,00"},
            ],
        ),
        # Pesquisado, sem mudança nas ofertas: a versão existe, e o histórico diz de qual item.
        (
            versao(item(oferta("Alfa", 1890))),
            versao(item(oferta("Alfa", 1890), dia=27), acao="precos"),
            [{"tipo": "preco", "item": "Sensor"}],
        ),
        (versao(item()), versao(item(pesquisado=True), acao="precos"), [{"tipo": "preco", "item": "Sensor"}]),
        (
            versao(item(oferta("Alfa", 1890))),
            versao(item(), acao="oferta"),
            [{"tipo": "oferta", "item": "Sensor", "campo": "Alfa", "antes": "R$ 18,90"}],
        ),
        (versao(item()), versao(item(), acao="envio"), [{"tipo": "envio", "item": "", "depois": "1"}]),
    ],
)
def test_comparar(antes: Versao | None, depois: Versao, esperado: list[dict[str, str]]) -> None:
    assert [mudanca.model_dump(exclude_none=True) for mudanca in comparar(antes, depois)] == esperado
