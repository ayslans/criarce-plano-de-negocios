"""`config.test.ts` portado."""

import re

import pytest
from conftest import RAIZ

from criarce.config import ler_config
from criarce.erros import ErroOperacional

VALIDO = {
    "GOOGLE_CLIENT_ID": "cliente-ficticio.apps.googleusercontent.com",
    "GOOGLE_CLIENT_SECRET": "segredo-ficticio",
    "GOOGLE_REDIRECT_URI": "http://localhost:3000/auth/google/callback",
    "DATABASE_URL": "postgres://usuario:senha@localhost:5432/app",
    "TOKEN_ENCRYPTION_KEY": "ab" * 32,
    "SESSION_SECRET": "s" * 32,
    "APP_FRONTEND_URL": "http://localhost:3000/planos",
}


def recusa(env: dict[str, str]) -> str:
    with pytest.raises(ErroOperacional) as erro:
        ler_config(env)
    return str(erro.value)


def test_le_a_configuracao_completa() -> None:
    config = ler_config(VALIDO)
    assert config.login
    assert len(config.login.chave_tokens) == 32
    assert not config.login.cookie_seguro
    assert (config.database_url, config.producao, config.chaves_dir) == (VALIDO["DATABASE_URL"], False, "data/chaves")
    assert "segredo-ficticio" not in repr(config) and "senha" not in repr(config)


def test_marca_o_cookie_como_seguro_em_https() -> None:
    https = {
        "GOOGLE_REDIRECT_URI": "https://exemplo.com/auth/google/callback",
        "APP_FRONTEND_URL": "https://EXEMPLO.com:443/planos",
    }
    login = ler_config({**VALIDO, **https}).login
    assert login and login.cookie_seguro


def test_sem_resend_api_key_mesmo_vazia_a_entrada_por_email_fica_desligada() -> None:
    login = ler_config({**VALIDO, "RESEND_API_KEY": "", "RESEND_FROM": ""}).login
    assert login and (login.resend_api_key, login.resend_from) == (None, "CriarCE <onboarding@resend.dev>")
    com_chave = ler_config({**VALIDO, "RESEND_API_KEY": "chave"}).login
    assert com_chave and com_chave.resend_api_key == "chave"


@pytest.mark.parametrize("nome", VALIDO)
def test_sem_a_variavel_lanca_citando_o_nome(nome: str) -> None:
    assert f"- {nome}: ausente" in recusa({**VALIDO, nome: ""})


def test_lista_todas_as_variaveis_ausentes_de_uma_vez_e_nunca_mostra_valores() -> None:
    mensagem = recusa({**VALIDO, "GOOGLE_CLIENT_ID": "", "TOKEN_ENCRYPTION_KEY": "curta"})
    assert mensagem == (
        "Configuração do login inválida:\n- GOOGLE_CLIENT_ID: ausente\n"
        "- TOKEN_ENCRYPTION_KEY: precisa ter 64 caracteres hexadecimais"
    )


@pytest.mark.parametrize("nome", ["APP_FRONTEND_URL", "GOOGLE_REDIRECT_URI"])
@pytest.mark.parametrize("url", ["http://exemplo.com/caminho", "ftp://localhost/caminho", "caminho", "https://"])
def test_url_so_aceita_https_ou_http_local(nome: str, url: str) -> None:
    assert f"{nome}: precisa ser uma URL https" in recusa({**VALIDO, nome: url})


@pytest.mark.parametrize(
    "uri",
    [
        "http://localhost:8080/auth/google/callback",
        "http://127.0.0.1:3000/auth/google/callback",
        "https://localhost:3000/auth/google/callback",
        "http://localhost:3000/auth/callback",
    ],
    ids=["outra porta", "outro host", "outro protocolo", "outro caminho"],
)
def test_recusa_google_redirect_uri_diferente_do_app(uri: str) -> None:
    assert "GOOGLE_REDIRECT_URI: precisa ser a origem" in recusa({**VALIDO, "GOOGLE_REDIRECT_URI": uri})


@pytest.mark.parametrize(
    "url",
    [
        "usuario:senha-sigilosa@localhost/app",
        "https://u:senha-sigilosa@localhost/app",
        "postgres://u:senha-sigilosa#1@localhost/app",
    ],
)
def test_recusa_database_url_malformada_sem_mostrar_o_valor(url: str) -> None:
    mensagem = recusa({**VALIDO, "DATABASE_URL": url})
    assert "DATABASE_URL" in mensagem and "sigilosa" not in mensagem


def test_aceita_database_url_com_postgresql() -> None:
    ler_config({**VALIDO, "DATABASE_URL": "postgresql://u:s@localhost/app"})


@pytest.mark.parametrize("nome", ["SESSION_SECRET", "TOKEN_ENCRYPTION_KEY"])
def test_recusa_o_valor_de_exemplo_do_env_example(nome: str) -> None:
    exemplo = re.search(f"^# {nome}=(.+)$", (RAIZ / ".env.example").read_text(encoding="utf-8"), re.MULTILINE)
    assert exemplo and nome in recusa({**VALIDO, nome: exemplo[1].strip()})


def test_auth_desativada_devolve_login_none_em_desenvolvimento_e_lanca_em_producao() -> None:
    url = VALIDO["DATABASE_URL"]
    assert ler_config({"AUTH_DESATIVADA": "1", "DATABASE_URL": url}).login is None
    assert "AUTH_DESATIVADA" in recusa({**VALIDO, "AUTH_DESATIVADA": "1", "AMBIENTE": "producao"})


def test_database_url_e_obrigatoria_mesmo_sem_login() -> None:
    assert "- DATABASE_URL: ausente" in recusa({"AUTH_DESATIVADA": "1"})
