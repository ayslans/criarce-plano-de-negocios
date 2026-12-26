"""Documentos da jornada."""

from typing import Literal

type TipoDocumento = Literal["plano", "requisitos", "levantamento"]

# Os que a startup escreve, na ordem em que aparecem.
DA_STARTUP: tuple[TipoDocumento, ...] = ("plano", "requisitos", "levantamento")
NOMES: dict[str, str] = {
    "plano": "Plano de Negócios",
    "requisitos": "Documento de Requisitos",
    "levantamento": "Levantamento Técnico",
}
