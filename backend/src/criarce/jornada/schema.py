"""Perfil e trilha, com as mesmas regras do formulário de boas-vindas."""

import re
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from criarce.seguranca.canonico import ESPACOS_JS


def _aparar(texto: str) -> str:
    return texto.strip(ESPACOS_JS)


# `[0-9]`: o `\d` do Python aceitaria dígitos de outros alfabetos.
def _telefone(texto: str) -> str:
    digitos = len(re.findall("[0-9]", texto))
    if texto and not (re.fullmatch(f"[0-9(){ESPACOS_JS}-]+", texto) and 10 <= digitos <= 11):
        raise ValueError("telefone inválido")
    return texto


def _confirmado(valor: bool) -> bool:
    if not valor:
        raise ValueError("confirmação ausente")
    return valor


type _Aparado = Annotated[str, AfterValidator(_aparar)]
type _Ate120 = Annotated[_Aparado, Field(min_length=1, max_length=120)]
type _Ate80 = Annotated[_Aparado, Field(min_length=1, max_length=80)]


class _Modelo(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")


class Perfil(_Modelo):
    nome: _Ate120
    startup: _Ate120
    papel: _Ate80
    cidade: _Ate80
    telefone: Annotated[_Aparado, Field(max_length=30), AfterValidator(_telefone)]
    # `Literal[True]` aceitaria `1`.
    maiorDeIdade: Annotated[bool, AfterValidator(_confirmado)]


type _Trilha = Literal["ideacao", "tracao"] | None


class Jornada(_Modelo):
    perfil: Perfil
    trilha: _Trilha


class DadosDaEquipe(_Modelo):
    """O que é da equipe, e não de cada pessoa. Prevalece sobre o perfil de quem participa."""

    startup: _Ate120
    cidade: _Ate80
    trilha: _Trilha
