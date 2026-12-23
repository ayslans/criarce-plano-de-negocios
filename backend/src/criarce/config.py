"""Variáveis de ambiente validadas, com as regras e mensagens de `config.ts`."""

import os
import re
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from urllib.parse import SplitResult, urlsplit

from criarce.erros import ErroOperacional

_LOCAIS = ("localhost", "127.0.0.1", "::1")
_PORTAS = {"http": 80, "https": 443}
_REMETENTE = "CriarCE <onboarding@resend.dev>"


@dataclass(frozen=True)
class ConfigLogin:
    google_client_id: str
    google_client_secret: str = field(repr=False)
    google_redirect_uri: str
    chave_tokens: bytes = field(repr=False)
    segredo_sessao: str = field(repr=False)
    app_url: str
    cookie_seguro: bool
    # Sem a chave, a entrada por e-mail não é oferecida.
    resend_api_key: str | None = field(repr=False)
    resend_from: str


@dataclass(frozen=True)
class Config:
    database_url: str = field(repr=False)
    # `None` com o login desativado.
    login: ConfigLogin | None
    producao: bool
    chaves_dir: str


def _partes(url: str) -> SplitResult | None:
    try:
        partes = urlsplit(url)
        partes.port  # noqa: B018  porta inválida só lança na leitura
    except ValueError:
        return None
    return partes


def _url_permitida(url: str) -> bool:
    partes = _partes(url)
    if not partes or not partes.hostname or any(c.isspace() for c in partes.netloc):
        return False
    return partes.scheme == "https" or (partes.scheme == "http" and partes.hostname in _LOCAIS)


def _url_de_postgres(url: str) -> bool:
    partes = _partes(url)
    return partes is not None and partes.scheme in ("postgres", "postgresql")


# Esquema, host e porta, como o `URL` do JavaScript os normaliza.
def _origem(partes: SplitResult) -> tuple[str, str, str | None, int | None]:
    usuario = partes.netloc.rpartition("@")[0]
    return partes.scheme, usuario, partes.hostname, partes.port or _PORTAS.get(partes.scheme)


def _callback_do_app(redirect: str, app_url: str) -> bool:
    volta, app = urlsplit(redirect), urlsplit(app_url)
    caminho = (volta.path, volta.query, volta.fragment)
    return _origem(volta) == _origem(app) and caminho == ("/auth/google/callback", "", "")


_URL: tuple[Callable[[str], bool], str] = (_url_permitida, "precisa ser uma URL https (http só em localhost)")
_REGRAS: dict[str, tuple[Callable[[str], bool], str] | None] = {
    "GOOGLE_CLIENT_ID": None,
    "GOOGLE_CLIENT_SECRET": None,
    "GOOGLE_REDIRECT_URI": _URL,
    "DATABASE_URL": (
        _url_de_postgres,
        "precisa ser uma URL postgres:// (caracteres especiais da senha codificados)",
    ),
    "TOKEN_ENCRYPTION_KEY": (
        lambda v: re.fullmatch("[0-9a-fA-F]{64}", v) is not None,
        "precisa ter 64 caracteres hexadecimais",
    ),
    "SESSION_SECRET": (lambda v: len(v) >= 32, "precisa ter ao menos 32 caracteres"),
    "APP_FRONTEND_URL": _URL,
}


def ler_config(env: Mapping[str, str] | None = None) -> Config:
    env = os.environ if env is None else env
    desativada = env.get("AUTH_DESATIVADA") == "1"
    producao = env.get("AMBIENTE") == "producao"
    if desativada and producao:
        raise ErroOperacional("AUTH_DESATIVADA=1 não é permitida em produção")

    # O compose repassa variáveis vazias: vazio conta como ausente.
    lido = {nome: valor for nome, valor in env.items() if valor}
    nomes = ["DATABASE_URL"] if desativada else list(_REGRAS)
    # As mensagens nunca incluem o valor recebido: segredo não chega ao log.
    problemas: dict[str, str] = {}
    for nome in nomes:
        regra = _REGRAS[nome]
        if nome not in lido:
            problemas[nome] = "ausente"
        elif regra and not regra[0](lido[nome]):
            problemas[nome] = regra[1]
    # A comparação entre as duas URLs só roda com ambas válidas e nada ausente.
    urls = ("GOOGLE_REDIRECT_URI", "APP_FRONTEND_URL")
    comparaveis = not desativada and "ausente" not in problemas.values() and not any(u in problemas for u in urls)
    if comparaveis and not _callback_do_app(lido["GOOGLE_REDIRECT_URI"], lido["APP_FRONTEND_URL"]):
        problemas["GOOGLE_REDIRECT_URI"] = "precisa ser a origem de APP_FRONTEND_URL seguida de /auth/google/callback"
    if problemas:
        linhas = "".join(f"\n- {nome}: {problema}" for nome, problema in problemas.items())
        raise ErroOperacional(f"Configuração do login inválida:{linhas}")

    login = None
    if not desativada:
        login = ConfigLogin(
            google_client_id=lido["GOOGLE_CLIENT_ID"],
            google_client_secret=lido["GOOGLE_CLIENT_SECRET"],
            google_redirect_uri=lido["GOOGLE_REDIRECT_URI"],
            chave_tokens=bytes.fromhex(lido["TOKEN_ENCRYPTION_KEY"]),
            segredo_sessao=lido["SESSION_SECRET"],
            app_url=lido["APP_FRONTEND_URL"],
            cookie_seguro=urlsplit(lido["APP_FRONTEND_URL"]).scheme == "https",
            resend_api_key=lido.get("RESEND_API_KEY"),
            resend_from=lido.get("RESEND_FROM", _REMETENTE),
        )
    return Config(lido["DATABASE_URL"], login, producao, env.get("CHAVES_DIR", "data/chaves"))
