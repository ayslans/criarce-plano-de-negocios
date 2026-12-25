"""Nome da startup, cifrado com a chave do servidor: quem não participa da equipe o lê sem a chave dos documentos."""

from uuid import UUID

from criarce.seguranca.chaves import Chaves
from criarce.seguranca.envelope import abrir_json, selar_json


def _contexto(equipe_id: UUID) -> str:
    return f"equipe|{equipe_id}|nome"


# Como JSON, que aceita o surrogate solto que o perfil também aceita.
def selar_nome(chaves: Chaves, equipe_id: UUID, nome: str) -> bytes:
    return selar_json(nome, chaves.cifra, _contexto(equipe_id))


def abrir_nome(chaves: Chaves, equipe_id: UUID, envelope: bytes) -> str:
    nome = abrir_json(envelope, chaves.cifra, _contexto(equipe_id))
    assert isinstance(nome, str)
    return nome
