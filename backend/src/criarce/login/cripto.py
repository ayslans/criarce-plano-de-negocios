"""Cifra de tokens (`iv:tag:dados` em base64) e hash de token, como em `cripto.ts`."""

import base64
import hashlib

from criarce.seguranca.envelope import abrir, selar


def cifrar(texto: str, chave: bytes) -> str:
    selado = selar(texto.encode(), chave, "")
    return ":".join(base64.b64encode(parte).decode() for parte in (selado[:12], selado[12:28], selado[28:]))


def decifrar(cifrado: str, chave: bytes) -> str:
    try:
        iv, tag, dados = (base64.b64decode(parte) for parte in cifrado.split(":"))
    except ValueError:
        raise ValueError("Conteúdo cifrado inválido") from None
    if len(iv) != 12 or len(tag) != 16:
        raise ValueError("Conteúdo cifrado inválido")
    return abrir(iv + tag + dados, chave, "").decode("utf-8", "replace")


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
