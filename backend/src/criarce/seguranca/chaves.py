"""Arquivos de chave e derivações da chave mestra, como em `chaves.ts`."""

import errno
import hmac
import os
import re
import secrets
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

from criarce.erros import ChaveMestraError, ErroOperacional
from criarce.seguranca.canonico import ESPACOS_JS

Segredo = Literal["mestra", "senha-app"]

# O Windows e alguns volumes não sincronizam pastas.
_SEM_SUPORTE = (errno.EISDIR, errno.EPERM, errno.EACCES, errno.EINVAL, errno.ENOTSUP, errno.EROFS)


@dataclass(frozen=True)
class Chaves:
    hash: bytes = field(repr=False)
    cifra: bytes = field(repr=False)


def dir_chaves() -> str:
    return os.environ.get("CHAVES_DIR", "data/chaves")


def _ler(diretorio: str | Path, nome: Segredo) -> str | None:
    try:
        conteudo = Path(diretorio, nome).read_text(encoding="utf-8", errors="replace").strip(ESPACOS_JS)
    except FileNotFoundError:
        return None
    if not re.fullmatch("[0-9a-f]{64}", conteudo):
        raise ErroOperacional(f"Arquivo de chave inválido: {nome}")
    return conteudo


def ler_mestra(diretorio: str | Path) -> bytes | None:
    conteudo = _ler(diretorio, "mestra")
    return bytes.fromhex(conteudo) if conteudo else None


def ler_senha_do_app(diretorio: str | Path) -> str | None:
    return _ler(diretorio, "senha-app")


# Sem isto, uma queda de energia pode levar o nome do arquivo, mesmo com o conteúdo já no disco.
def _sincronizar_pasta(pasta: Path) -> None:
    try:
        aberta = os.open(pasta, os.O_RDONLY)
        try:
            os.fsync(aberta)
        finally:
            os.close(aberta)
    except OSError as erro:
        # No Windows, abrir a raiz do disco responde ENOENT.
        if erro.errno not in _SEM_SUPORTE and not (os.name == "nt" and pasta == pasta.parent):
            raise


def criar_segredo(diretorio: str | Path, nome: Segredo) -> str:
    """Ao voltar, o segredo já está no disco: o que for cifrado com ele nunca existe sem ele."""
    destino = Path(diretorio)
    caminho = [destino, *destino.parents]
    for pasta in reversed(caminho):
        pasta.mkdir(mode=0o700, exist_ok=True)
    temporario = destino / f".{nome}.{uuid.uuid4()}"
    try:
        with open(temporario, "xb", opener=lambda alvo, flags: os.open(alvo, flags, 0o600)) as arquivo:
            arquivo.write(secrets.token_hex(32).encode())
            arquivo.flush()
            os.fsync(arquivo.fileno())
        # O link só cria o nome final já com o conteúdo completo, e nunca sobrescreve.
        os.link(temporario, destino / nome)
    except FileExistsError:
        pass
    finally:
        temporario.unlink(missing_ok=True)
    # Cada nome novo está gravado na pasta acima dele.
    for pasta in caminho:
        _sincronizar_pasta(pasta)
    conteudo = _ler(destino, nome)
    if not conteudo:
        raise ErroOperacional(f"Arquivo de chave ausente: {nome}")
    return conteudo


def _hmac(chave: bytes, entrada: str) -> bytes:
    return hmac.digest(chave, entrada.encode(), "sha256")


def derivar_chaves(mestra: bytes) -> Chaves:
    return Chaves(hash=_hmac(mestra, "criarce|hash|v1"), cifra=_hmac(mestra, "criarce|cifra|v1"))


def ler_chaves(diretorio: str | Path) -> Chaves:
    """As chaves como o `migrar` as deixou. Ausentes ou ilegíveis, lança."""
    try:
        mestra = ler_mestra(diretorio)
    except Exception as erro:
        raise ChaveMestraError from erro
    if not mestra:
        raise ChaveMestraError
    return derivar_chaves(mestra)


def _assinar(chaves: Chaves, entrada: str) -> str:
    return _hmac(chaves.hash, entrada).hex()


def impressao_da_chave(chaves: Chaves) -> str:
    return _assinar(chaves, "v1|impressao")


def account_hash(chaves: Chaves, sujeito: str) -> str:
    return _assinar(chaves, f"v1|conta|{sujeito}")


def natural_key_hash(chaves: Chaves, tipo: str, chave: str) -> str:
    return _assinar(chaves, f"v1|{tipo}|{chave}")
