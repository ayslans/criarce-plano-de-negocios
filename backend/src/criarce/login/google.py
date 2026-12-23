"""Login pelo Google: PKCE, troca do código e leitura do perfil."""

import asyncio
import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from urllib.parse import urlencode

import httpx
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, ValidationError

from criarce.config import ConfigLogin
from criarce.login.cookies import base64url
from criarce.login.usuarios import LoginGoogle

_ESCOPO = "openid email profile"
# Total da chamada; o limite do httpx vale por etapa, e uma resposta aos poucos passaria dele.
TEMPO_LIMITE_S = 8
_ERROS = ("invalid_grant", "invalid_client", "invalid_request", "redirect_uri_mismatch", "unauthorized_client")


class CodigoInvalido(Exception):
    def __init__(self) -> None:
        super().__init__("O código de login do Google expirou ou já foi usado.")


class EmailNaoVerificado(Exception):
    def __init__(self) -> None:
        super().__init__("O Google não confirmou o e-mail desta conta.")


# O motivo vai para o log: só recebe status, nome ou código de erro, nunca conteúdo da resposta.
class GoogleIndisponivel(Exception):
    def __init__(self, motivo: str) -> None:
        super().__init__(f"Falha ao falar com o Google: {motivo}")


# Surrogate solto não cabe em UTF-8, e o Pydantic o aceita.
def sem_surrogate(texto: str) -> str:
    texto.encode()
    return texto


type _Texto = Annotated[str, AfterValidator(sem_surrogate)]


class _Tokens(BaseModel):
    model_config = ConfigDict(strict=True)

    access_token: Annotated[_Texto, Field(min_length=1)]
    # O padrão não é validado: `null` ou vazio são recusados, e a ausência não.
    refresh_token: Annotated[_Texto, Field(min_length=1)] = ""
    expires_in: Annotated[float, Field(gt=0, allow_inf_nan=False)]
    scope: _Texto = _ESCOPO


class _Perfil(BaseModel):
    model_config = ConfigDict(strict=True)

    sub: Annotated[_Texto, Field(min_length=1, max_length=255)]
    email: Annotated[_Texto, Field(min_length=1, max_length=255)]
    name: Annotated[_Texto, Field(max_length=255)] | None = None
    picture: _Texto | None = None


def gerar_state() -> str:
    return secrets.token_hex(32)


def desafio_de(verifier: str) -> str:
    return base64url(hashlib.sha256(verifier.encode()).digest())


def gerar_pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(32)
    return verifier, desafio_de(verifier)


def url_de_autorizacao(login: ConfigLogin, state: str, challenge: str) -> str:
    parametros = {
        "client_id": login.google_client_id,
        "redirect_uri": login.google_redirect_uri,
        "response_type": "code",
        "scope": _ESCOPO,
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        # Sem isto, quem sai volta direto para a mesma conta, sem poder trocar.
        "prompt": "select_account",
    }
    return f"https://accounts.google.com/o/oauth2/v2/auth?{urlencode(parametros)}"


async def _chamar(http: httpx.AsyncClient, etapa: str, metodo: str, url: str, **opcoes: Any) -> tuple[int, Any]:
    try:
        async with asyncio.timeout(TEMPO_LIMITE_S):
            resposta = await http.request(metodo, url, **opcoes)
    except Exception as erro:  # noqa: BLE001
        # Sem encadear: a mensagem original pode citar o pedido.
        raise GoogleIndisponivel(f"{etapa}, {type(erro).__name__}") from None
    try:
        return resposta.status_code, resposta.json()
    except (ValueError, RecursionError):
        return resposta.status_code, None


async def trocar_codigo(http: httpx.AsyncClient, login: ConfigLogin, code: str, verifier: str) -> LoginGoogle:
    formulario = {
        "code": code,
        "client_id": login.google_client_id,
        "client_secret": login.google_client_secret,
        "redirect_uri": login.google_redirect_uri,
        "code_verifier": verifier,
        "grant_type": "authorization_code",
    }
    status, corpo = await _chamar(http, "token", "POST", "https://oauth2.googleapis.com/token", data=formulario)
    if status != 200:
        recebido = corpo.get("error") if isinstance(corpo, dict) else None
        erro = recebido if recebido in _ERROS else ""
        if erro == "invalid_grant":
            raise CodigoInvalido
        raise GoogleIndisponivel(f"token, status {status} {erro}".strip())
    try:
        tokens = _Tokens.model_validate(corpo)
    except ValidationError:
        raise GoogleIndisponivel("token, formato inesperado") from None

    cabecalhos = {"Authorization": f"Bearer {tokens.access_token}"}
    url = "https://openidconnect.googleapis.com/v1/userinfo"
    status, corpo = await _chamar(http, "userinfo", "GET", url, headers=cabecalhos)
    if status != 200:
        raise GoogleIndisponivel(f"userinfo, status {status}")
    try:
        perfil = _Perfil.model_validate(corpo)
    except ValidationError:
        raise GoogleIndisponivel("userinfo, formato inesperado") from None
    if corpo.get("email_verified") is not True:
        raise EmailNaoVerificado

    return LoginGoogle(
        sub=perfil.sub,
        email=perfil.email,
        nome=perfil.name,
        avatar_url=perfil.picture,
        access_token=tokens.access_token,
        refresh_token=tokens.refresh_token or None,
        expira_em=datetime.now(UTC) + timedelta(seconds=tokens.expires_in),
        escopo=tokens.scope,
    )
