"""Hashes de senha (scrypt) e de código de login, como em `senhas.ts` e `codigos.ts`."""

import asyncio
import base64
import hashlib
import hmac
import os
import unicodedata
from concurrent.futures import ThreadPoolExecutor

_TAMANHO_HASH = 32
# Custo recomendado pela OWASP, com 32 MB por cálculo. Ao mudar, troque também a versão do hash gravado.
_VERSAO = "scrypt-15-8-3"
# Fora do executor padrão: uma rajada de tentativas de login usa no máximo 128 MB e não trava o resto do app.
_EXECUTOR = ThreadPoolExecutor(4, thread_name_prefix="scrypt")


def _scrypt(senha: str, sal: bytes) -> bytes:
    # Sem trim: espaço faz parte da senha. NFKC: o mesmo acento digitado em aparelhos diferentes dá o mesmo hash.
    normalizada = unicodedata.normalize("NFKC", senha).encode()
    return hashlib.scrypt(normalizada, salt=sal, n=2**15, r=8, p=3, maxmem=64 * 1024 * 1024, dklen=_TAMANHO_HASH)


async def _derivar(senha: str, sal: bytes) -> bytes:
    return await asyncio.get_running_loop().run_in_executor(_EXECUTOR, _scrypt, senha, sal)


async def hash_senha(senha: str) -> str:
    sal = os.urandom(16)
    hash_ = await _derivar(senha, sal)
    return ":".join([_VERSAO, base64.b64encode(sal).decode(), base64.b64encode(hash_).decode()])


# Sem hash (e-mail desconhecido, sem senha ou bloqueado) o cálculo é feito assim mesmo: o tempo não revela quem tem conta.
async def senha_confere(senha: str, gravado: str | None) -> bool:
    partes = (gravado or "").split(":")
    sal, hash_ = partes[1:3] if len(partes) >= 3 else ("", "")
    calculado = await _derivar(senha, base64.b64decode(sal) if sal else os.urandom(16))
    return bool(hash_) and hmac.compare_digest(calculado, base64.b64decode(hash_))


# HMAC, e não hash simples: são só um milhão de códigos, fáceis de testar por quem lesse o banco.
def hash_codigo(email: str, codigo: str, segredo: str) -> str:
    return hmac.digest(segredo.encode(), f"codigo-login:{email}:{codigo}".encode(), "sha256").hex()
