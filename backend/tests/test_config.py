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


# O remetente de teste do Resend só entrega ao dono da conta: por isso, ele não conta como configuração.
@pytest.mark.parametrize(
    ("chave", "remetente", "avisos"),
    [
        ("", "a", False),
        ("c", "", False),
        ("c", "CriarCE <aviso@exemplo.test>", True),
        ("c", "CriarCE <onboarding@resend.dev>", False),
        ("c", "Onboarding@Resend.dev", False),
    ],
)
def test_o_aviso_por_email_exige_a_chave_e_o_remetente(chave: str, remetente: str, avisos: bool) -> None:
    login = ler_config({**VALIDO, "RESEND_API_KEY": chave, "RESEND_FROM": remetente}).login
    assert login and login.avisos == avisos


@pytest.mark.parametrize("nome", VALIDO)
def test_sem_a_variavel_lanca_citando_o_nome(nome: str) -> None:
    assert f"- {nome}: ausente" in recusa({**VALIDO, nome: ""})


def test_lista_todas_as_variaveis_ausentes_de_uma_vez_e_nunca_mostra_valores() -> None:
    mensagem = recusa({**VALIDO, "GOOGLE_CLIENT_ID": "", "SESSION_SECRET": "curta"})
    assert mensagem == (
        "Configuração do login inválida:\n- GOOGLE_CLIENT_ID: ausente\n"
        "- SESSION_SECRET: precisa ter ao menos 32 caracteres"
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


def test_recusa_o_valor_de_exemplo_do_env_example() -> None:
    exemplo = re.search("^# SESSION_SECRET=(.+)$", (RAIZ / ".env.example").read_text(encoding="utf-8"), re.MULTILINE)
    assert exemplo and "SESSION_SECRET" in recusa({**VALIDO, "SESSION_SECRET": exemplo[1].strip()})


def test_ignora_a_chave_de_tokens_que_ficou_no_env() -> None:
    assert ler_config({**VALIDO, "TOKEN_ENCRYPTION_KEY": "curta"}).login


def test_auth_desativada_devolve_login_none_em_desenvolvimento_e_lanca_em_producao() -> None:
    url = VALIDO["DATABASE_URL"]
    assert ler_config({"AUTH_DESATIVADA": "1", "DATABASE_URL": url}).login is None
    assert "AUTH_DESATIVADA" in recusa({**VALIDO, "AUTH_DESATIVADA": "1", "AMBIENTE": "producao"})


def test_database_url_e_obrigatoria_mesmo_sem_login() -> None:
    assert "- DATABASE_URL: ausente" in recusa({"AUTH_DESATIVADA": "1"})


def test_sem_openai_api_key_mesmo_vazia_a_ia_fica_desligada() -> None:
    assert ler_config(VALIDO).ia is None
    assert ler_config({**VALIDO, "OPENAI_API_KEY": "", "IA_DATABASE_URL": "invalida"}).ia is None


def test_le_a_configuracao_da_ia() -> None:
    ia = ler_config({**VALIDO, "OPENAI_API_KEY": "sk-ficticia", "IA_DATABASE_URL": "", "IA_MODELO": ""}).ia
    assert ia and (ia.openai_api_key, ia.database_url, ia.modelo) == ("sk-ficticia", None, "gpt-4o-mini")
    url = "postgres://leitura:senha@localhost:5432/criarce_ia"
    ia = ler_config({**VALIDO, "OPENAI_API_KEY": "sk-ficticia", "IA_DATABASE_URL": url, "IA_MODELO": "outro"}).ia
    assert ia and (ia.database_url, ia.modelo) == (url, "outro")
    assert "sk-ficticia" not in repr(ia) and "senha" not in repr(ia)


def test_a_chave_do_serper_so_vale_com_a_da_openai_e_nao_aparece_ao_mostrar_a_configuracao() -> None:
    com_ia = {**VALIDO, "OPENAI_API_KEY": "sk-ficticia"}
    ia = ler_config({**com_ia, "SERPER_API_KEY": "chave-do-serper"}).ia
    assert ia and ia.serper_api_key == "chave-do-serper" and "chave-do-serper" not in repr(ia)
    vazia = ler_config({**com_ia, "SERPER_API_KEY": ""}).ia
    assert vazia and vazia.serper_api_key is None
    assert ler_config({**VALIDO, "SERPER_API_KEY": "chave-do-serper"}).ia is None


def test_recusa_ia_database_url_malformada_sem_mostrar_o_valor() -> None:
    mensagem = recusa({**VALIDO, "OPENAI_API_KEY": "sk-ficticia", "IA_DATABASE_URL": "https://u:sigilo@localhost/a"})
    assert mensagem.startswith("Configuração da IA inválida:\n- IA_DATABASE_URL: precisa ser uma URL postgres://")
    assert "sigilo" not in mensagem
