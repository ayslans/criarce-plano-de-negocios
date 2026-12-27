"""O que falta para enviar o plano: os códigos de `verificarCompletude`, da tela, na mesma ordem.

Os casos de `tests/paridade/completude.json` conferem os dois lados.
"""

from criarce.planos.schema import Plano
from criarce.seguranca.canonico import ESPACOS_JS


def pendencias(plano: Plano) -> list[str]:
    financeiro = plano.financeiro
    fixos, vendas = financeiro.custosFixos, financeiro.faturamento
    completos = {
        "T1.02": bool(plano.sumario.resumoNegocio.strip(ESPACOS_JS)),
        "T5.01": any(grupo.itens for _, grupo in financeiro.investimentoFixo),
        "T5.03": bool(vendas.produtos or vendas.servicos),
        "T5.05": bool(fixos.outros) or any(valor > 0 for campo, valor in fixos if campo != "outros"),
    }
    return [codigo for codigo, completo in completos.items() if not completo]
