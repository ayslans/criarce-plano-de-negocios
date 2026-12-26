"""Variáveis de ambiente validadas."""

import os
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from urllib.parse import SplitResult, urlsplit

from criarce.erros import ErroOperacional

_LOCAIS = ("localhost", "127.0.0.1", "::1")
_PORTAS = {"http": 80, "https": 443}
_REMETENTE = "CriarCE <onboarding@resend.dev>"
_MODELO_IA = "gpt-4o-mini"


@dataclass(frozen=True)
class ConfigLogin:
    google_client_id: str
    google_client_secret: str = field(repr=False)
    google_redirect_uri: str
    segredo_sessao: str = field(repr=False)
    app_url: str
    cookie_seguro: bool
    # Sem a chave, a entrada por e-mail não é oferecida.
    resend_api_key: str | None = field(repr=False)
    resend_from: str
    # Se os avisos de parecer saem. O remetente de teste do Resend só entrega ao dono da conta, e não conta.
    avisos: bool


@dataclass(frozen=True)
class ConfigIa:
    openai_api_key: str = field(repr=False)
    # Sem a base de conhecimento, há sugestões sem fontes.
    database_url: str | None = field(repr=False)
    modelo: str
    # Sem a chave do Serper, a pesquisa de preços não é oferecida.
    serper_api_key: str | None = field(default=None, repr=False)


@dataclass(frozen=True)
class Config:
    database_url: str = field(repr=False)
    # `None` com o login desativado.
    login: ConfigLogin | None
    producao: bool
    chaves_dir: str
    # `None` sem a chave da OpenAI: o app funciona sem as sugestões.
    ia: ConfigIa | None = None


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
_POSTGRES: tuple[Callable[[str], bool], str] = (
    _url_de_postgres,
    "precisa ser uma URL postgres:// (caracteres especiais da senha codificados)",
)
_REGRAS: dict[str, tuple[Callable[[str], bool], str] | None] = {
    "GOOGLE_CLIENT_ID": None,
    "GOOGLE_CLIENT_SECRET": None,
    "GOOGLE_REDIRECT_URI": _URL,
    "DATABASE_URL": _POSTGRES,
    "SESSION_SECRET": (lambda v: len(v) >= 32, "precisa ter ao menos 32 caracteres"),
    "APP_FRONTEND_URL": _URL,
}


def ler_ia(lido: Mapping[str, str]) -> ConfigIa | None:
    if not lido.get("OPENAI_API_KEY"):
        return None
    url = lido.get("IA_DATABASE_URL")
    if url and not _url_de_postgres(url):
        raise ErroOperacional(f"Configuração da IA inválida:\n- IA_DATABASE_URL: {_POSTGRES[1]}")
    return ConfigIa(
        lido["OPENAI_API_KEY"], url, lido.get("IA_MODELO") or _MODELO_IA, lido.get("SERPER_API_KEY") or None
    )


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
            segredo_sessao=lido["SESSION_SECRET"],
            app_url=lido["APP_FRONTEND_URL"],
            cookie_seguro=urlsplit(lido["APP_FRONTEND_URL"]).scheme == "https",
            resend_api_key=lido.get("RESEND_API_KEY"),
            resend_from=lido.get("RESEND_FROM", _REMETENTE),
            # O remetente de teste do Resend só entrega ao dono da conta: por isso, não conta.
            avisos="RESEND_API_KEY" in lido and "@resend.dev" not in lido.get("RESEND_FROM", _REMETENTE).lower(),
        )
    return Config(lido["DATABASE_URL"], login, producao, env.get("CHAVES_DIR", "data/chaves"), ler_ia(lido))
