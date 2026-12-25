"""Os nomes da equipe, cifrados.

O da startup, com a chave do servidor: quem não participa da equipe o lê sem a chave dos documentos. O nome e a função
de cada pessoa, com a chave da equipe.
"""

from uuid import UUID

from criarce.jornada.schema import Perfil
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta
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


def _contexto_da_pessoa(equipe: Conta, usuario_id: UUID | None) -> str:
    return f"{equipe.account_hash}|pessoa|{usuario_id}"


# `equipe` é a conta da equipe, aberta pela própria pessoa.
def selar_perfil(equipe: Conta, perfil: Perfil) -> bytes:
    valor = perfil.model_dump(include={"nome", "papel"})
    return selar_json(valor, equipe.dek, _contexto_da_pessoa(equipe, equipe.usuario_id))


def abrir_perfil(equipe: Conta, usuario_id: UUID, envelope: bytes) -> dict[str, str]:
    perfil = abrir_json(envelope, equipe.dek, _contexto_da_pessoa(equipe, usuario_id))
    assert isinstance(perfil, dict)
    return perfil
