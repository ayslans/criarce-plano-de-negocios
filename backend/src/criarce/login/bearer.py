"""Token Bearer de 10 minutos, ligado a uma sessão."""

import hmac
from datetime import datetime
from uuid import UUID

import jwt
from pydantic import BaseModel

from criarce.login.sessoes import Acesso

VALIDADE_TOKEN_S = 600
_EMISSOR = "criarce"
_AUDIENCIA = "criarce-api"


class _Conteudo(BaseModel):
    sub: UUID
    sid: str
    exp: int


# Chave própria: o que for assinado com SESSION_SECRET para outro fim nunca vale como token.
def _chave(segredo: str) -> bytes:
    return hmac.digest(segredo.encode(), b"criarce|bearer|v1", "sha256")


def emitir_token(acesso: Acesso, segredo: str, agora: datetime) -> str:
    iat = int(agora.timestamp())
    conteudo = {
        "iss": _EMISSOR,
        "aud": _AUDIENCIA,
        "sub": str(acesso.usuario_id),
        "sid": acesso.sessao_hash,
        "iat": iat,
        "exp": iat + VALIDADE_TOKEN_S,
    }
    return jwt.encode(conteudo, _chave(segredo), algorithm="HS256")


def ler_token(token: str, segredo: str, agora: datetime) -> Acesso | None:
    try:
        lido = jwt.decode(
            token,
            _chave(segredo),
            algorithms=["HS256"],
            audience=_AUDIENCIA,
            issuer=_EMISSOR,
            # A validade é conferida abaixo, com o `agora` recebido.
            options={"require": ["exp", "aud", "iss", "sub", "sid"], "verify_exp": False, "verify_iat": False},
        )
        conteudo = _Conteudo.model_validate(lido)
    except (jwt.PyJWTError, ValueError):
        return None
    return Acesso(conteudo.sub, conteudo.sid) if agora.timestamp() < conteudo.exp else None
