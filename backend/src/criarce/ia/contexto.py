"""O que pode ser enviado à IA: a seção pedida, o resumo do negócio e o setor, com os dados pessoais ocultados."""

from pathlib import Path

from pydantic import BaseModel

from criarce.ia.mascarar import mascarar
from criarce.ia.sugestoes import MAX_ATUAIS, MAX_TEXTO, CampoPedido, PedidoSugestao
from criarce.planos.schema import Sumario


class CampoDoCatalogo(BaseModel):
    id: str
    rotulo: str
    orientacao: str
    lista: bool


class Bloco(BaseModel):
    secao: str
    titulo: str
    finalidade: str
    campos: list[CampoDoCatalogo]


class _Catalogo(BaseModel):
    versaoConsentimento: int
    blocos: dict[str, Bloco]


# Gerado da interface por `scripts/gerar-catalogo-ia.ts`: só o que está nele pode ser enviado.
_catalogo = _Catalogo.model_validate_json(Path(__file__).with_name("catalogo.json").read_bytes())
CATALOGO = _catalogo.blocos
VERSAO_CONSENTIMENTO = _catalogo.versaoConsentimento


def montar_pedido(bloco: str, rascunho: dict[str, list[str]], sumario: Sumario) -> PedidoSugestao | None:
    """`None` quando não há resumo do negócio. `rascunho` traz os textos da tela, por id de campo."""
    secao = CATALOGO[bloco]
    # No sumário, vale o que está na tela, que pode ainda não ter sido salvo.
    da_tela = rascunho if bloco == "sumario" else {}
    resumo = _preparar(da_tela.get("resumoNegocio", [sumario.resumoNegocio]))
    setor = _preparar(da_tela.get("setor", [sumario.setor]))
    if not resumo:
        return None

    return PedidoSugestao(
        secao=secao.titulo,
        finalidade=secao.finalidade,
        resumo=resumo[0],
        setor=setor[0] if setor else "",
        campos=[CampoPedido(**c.model_dump(), atual=_preparar(rascunho.get(c.id, []))) for c in secao.campos],
    )


# Mascara antes de cortar: um documento partido no corte deixaria de ser reconhecido.
def _preparar(textos: list[str]) -> list[str]:
    preenchidos = [texto.strip() for texto in textos if texto.strip()]
    return [mascarar(texto)[:MAX_TEXTO] for texto in preenchidos[:MAX_ATUAIS]]
