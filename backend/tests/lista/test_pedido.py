import json
import re
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from criarce.lista.pedido import PedidoDePesquisa, ResultadoDaPesquisa

ESPECIFICACAO = Path(__file__).parents[3] / "docs/superpowers/specs/2026-12-26-documentos-e-lista-de-compras.md"
PEDIDO, RESULTADO = (
    json.loads(bloco) for bloco in re.findall(r"```json\n(.*?)```", ESPECIFICACAO.read_text("utf8"), re.DOTALL)
)


def com(base: dict[str, Any], caminho: str, valor: Any) -> dict[str, Any]:
    copia: dict[str, Any] = json.loads(json.dumps(base))
    *pais, ultimo = [int(p) if p.isdigit() else p for p in caminho.split(".")]
    alvo: Any = copia
    for pai in pais:
        alvo = alvo[pai]
    alvo[ultimo] = valor
    return copia


def test_os_exemplos_da_especificacao_sao_validos_e_voltam_iguais() -> None:
    assert PedidoDePesquisa.model_validate(PEDIDO).model_dump(mode="json") == PEDIDO
    assert ResultadoDaPesquisa.model_validate(RESULTADO).model_dump(mode="json") == RESULTADO


@pytest.mark.parametrize(
    ("caminho", "valor"),
    [
        ("preco", 10),
        ("informado.preco", 10),
        ("busca.loja", "Loja"),
        ("versaoSchema", 2),
        ("tipo", "resultado_da_pesquisa"),
        ("informado.item", " "),
        ("informado.item", "a" * 121),
        ("informado.quantidade", 0),
        ("informado.quantidade", 10_000),
        ("informado.especificacoes", "a" * 501),
        ("informado.referencia", "a" * 301),
        ("busca.categoria", "a" * 61),
        ("busca.atributos", ["a"] * 9),
        ("busca.consultas", []),
        ("busca.consultas", ["a", "b", "c"]),
        ("busca.consultas", ["a" * 121]),
        ("busca.excluir", ["a"] * 6),
        ("mercado.moeda", "USD"),
    ],
)
def test_pedido_recusa_campo_a_mais_e_o_que_passa_dos_limites(caminho: str, valor: Any) -> None:
    with pytest.raises(ValidationError):
        PedidoDePesquisa.model_validate(com(PEDIDO, caminho, valor))


@pytest.mark.parametrize(
    ("caminho", "valor"),
    [
        ("ofertas.0.nota", 5),
        ("ofertas.0.precoCentavos", 0),
        ("ofertas.0.moeda", "USD"),
        ("ofertas.0.loja", " "),
        ("ofertas.0.link", "http://loja.example/sensor"),
        ("ofertas.0.link", "javascript:alert(1)"),
        ("ofertas.0.link", "https:///sensor"),
        ("ofertas.0.link", "https://loja.example/a\nb"),
        ("ofertas.0.link", "https://[loja"),
        ("ofertas.0.link", "https://loja.example/" + "a" * 2048),
        ("ofertas", RESULTADO["ofertas"] * 4),
        ("situacao", "falhou"),
        ("consultas", []),
    ],
)
def test_resultado_recusa_oferta_fora_do_formato(caminho: str, valor: Any) -> None:
    with pytest.raises(ValidationError):
        ResultadoDaPesquisa.model_validate(com(RESULTADO, caminho, valor))
