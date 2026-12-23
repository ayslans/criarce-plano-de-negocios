"""AES-256-GCM no formato `iv(12) | tag(16) | dados`, como em `envelope.ts`."""

import gzip
import json
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from criarce.seguranca.canonico import json_js


def _aes(chave: bytes) -> AESGCM:
    # O AESGCM também aceitaria 16 ou 24 bytes.
    if len(chave) != 32:
        raise ValueError("Chave inválida")
    return AESGCM(chave)


def selar(conteudo: bytes, chave: bytes, contexto: str) -> bytes:
    iv = os.urandom(12)
    selado = _aes(chave).encrypt(iv, conteudo, contexto.encode())
    # A biblioteca devolve `dados | tag`.
    return iv + selado[-16:] + selado[:-16]


def abrir(envelope: bytes, chave: bytes, contexto: str) -> bytes:
    if len(envelope) < 28:
        raise ValueError("Envelope inválido")
    return _aes(chave).decrypt(envelope[:12], envelope[28:] + envelope[12:28], contexto.encode())


def selar_json(valor: object, chave: bytes, contexto: str) -> bytes:
    return selar(gzip.compress(json_js(valor).encode()), chave, contexto)


def abrir_json(envelope: bytes, chave: bytes, contexto: str) -> object:
    valor: object = json.loads(gzip.decompress(abrir(envelope, chave, contexto)))
    return valor
