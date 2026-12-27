"""Os dois JSON da pesquisa de preços: o pedido, que reúne as especificações, e o resultado, com as ofertas."""

from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

from criarce.ia.sugestoes import sem_surrogate

MAX_ATRIBUTOS = 8
MAX_CONSULTAS = 2
MAX_EXCLUIR = 5
MAX_OFERTAS = 3
MAX_CATEGORIA = 60
MAX_ATRIBUTO = 80
MAX_CONSULTA = 120
MAX_EXCLUIDO = 40


def _de_loja(link: str) -> str:
    # O `urlsplit` ignora quebras de linha e tabulações, que mudariam o endereço aberto.
    partes = urlsplit(link)
    if partes.scheme != "https" or not partes.hostname or any(c.isspace() or not c.isprintable() for c in link):
        raise ValueError("link fora do formato")
    return link


def _texto(maximo: int, minimo: int = 1) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=minimo, max_length=maximo)


# Depois dos limites na anotação, para valer antes deles: um surrogate solto não tem forma em UTF-8.
_LEGIVEL = BeforeValidator(sem_surrogate)


class _Json(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Informado(_Json):
    """O que o mentor escreveu. A IA nunca altera estes campos."""

    item: Annotated[str, _texto(120), _LEGIVEL]
    quantidade: Annotated[int, Field(ge=1, le=9999, strict=True)]
    especificacoes: Annotated[str, _texto(500, 0), _LEGIVEL]
    # Link ou modelo.
    referencia: Annotated[str, _texto(300, 0), _LEGIVEL]


class Busca(_Json):
    """O que a IA preenche para facilitar a pesquisa."""

    categoria: Annotated[str, _texto(MAX_CATEGORIA)]
    atributos: Annotated[list[Annotated[str, _texto(MAX_ATRIBUTO)]], Field(max_length=MAX_ATRIBUTOS)]
    consultas: Annotated[list[Annotated[str, _texto(MAX_CONSULTA)]], Field(min_length=1, max_length=MAX_CONSULTAS)]
    excluir: Annotated[list[Annotated[str, _texto(MAX_EXCLUIDO)]], Field(max_length=MAX_EXCLUIR)]


class Mercado(_Json):
    pais: Literal["br"] = "br"
    idioma: Literal["pt-br"] = "pt-br"
    moeda: Literal["BRL"] = "BRL"


class PedidoDePesquisa(_Json):
    versaoSchema: Literal[1] = 1
    tipo: Literal["pedido_de_pesquisa"] = "pedido_de_pesquisa"
    itemId: str
    informado: Informado
    busca: Busca
    mercado: Mercado = Mercado()


class Oferta(_Json):
    loja: Annotated[str, _texto(200), _LEGIVEL]
    produto: Annotated[str, _texto(500), _LEGIVEL]
    precoCentavos: Annotated[int, Field(gt=0)]
    moeda: Literal["BRL"] = "BRL"
    link: Annotated[str, Field(max_length=2048), AfterValidator(_de_loja)]


class ResultadoDaPesquisa(_Json):
    versaoSchema: Literal[1] = 1
    tipo: Literal["resultado_da_pesquisa"] = "resultado_da_pesquisa"
    itemId: str
    # A versão da lista em que o pedido foi gravado.
    pedidoVersao: Annotated[int, Field(ge=1)]
    pesquisadoEm: datetime
    consultas: Annotated[list[str], Field(min_length=1, max_length=MAX_CONSULTAS)]
    situacao: Literal["encontrado", "sem_ofertas"]
    ofertas: Annotated[list[Oferta], Field(max_length=MAX_OFERTAS)]
