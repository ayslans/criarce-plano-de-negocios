"""`rotas.test.ts` portado: entrada pelo Google e saída."""

import asyncio
import json
import re
import time
from datetime import UTC, datetime
from typing import Any
from urllib.parse import parse_qsl, urlsplit
from uuid import UUID, uuid4

import httpx
import pytest

from criarce.banco import Pool
from criarce.login import google
from criarce.login.bearer import emitir_token
from criarce.login.cookies import DadosOAuth, abrir, assinar
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso, acesso_da_sessao

from .conftest import (
    CODE,
    EMAIL,
    ENV,
    FORA_DO_AR,
    ORIGEM,
    SEGREDO,
    TOKEN_GOOGLE,
    Con,
    Externo,
    Subir,
    cookie_de,
    registros,
    valor_de,
)

PERFIL = {
    "sub": "sub-1",
    "email": EMAIL,
    "email_verified": True,
    "name": "Ana",
    "picture": "https://exemplo.com/ana.png",
}
TOKENS = {
    "access_token": TOKEN_GOOGLE,
    "expires_in": 3599,
    "scope": "openid email profile",
    "token_type": "Bearer",
}
HTTPS = {
    "APP_FRONTEND_URL": "https://exemplo.com/planos",
    "GOOGLE_REDIRECT_URI": "https://exemplo.com/auth/google/callback",
}


def resposta(corpo: Any, status: int = 200) -> httpx.Response:
    return httpx.Response(status, json=corpo)


def google_responde(perfil: Any = PERFIL) -> list[httpx.Response | Exception]:
    return [resposta(TOKENS), resposta(perfil)]


def oauth(destino: str = "") -> str:
    return assinar(DadosOAuth("estado", "verificador", destino), SEGREDO, time.time())


async def pedir(cliente: httpx.AsyncClient, query: str, cookie: str | None = None) -> httpx.Response:
    return await cliente.get(f"/auth/google/callback?{query}", headers={"cookie": cookie} if cookie else {})


async def pedir_valido(cliente: httpx.AsyncClient, destino: str = "") -> httpx.Response:
    return await pedir(cliente, f"code={CODE}&state=estado", f"criarce_oauth={oauth(destino)}")


def conferir_oauth_limpo(r: httpx.Response) -> None:
    assert cookie_de(r, "criarce_oauth") == "criarce_oauth=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"
    assert r.headers["cache-control"] == "no-store"


def conferir_erro_no_login(r: httpx.Response, erro: str, tela: str = "/entrar") -> None:
    assert (r.status_code, r.headers["location"]) == (302, f"{ORIGEM}{tela}?erro={erro}")
    conferir_oauth_limpo(r)
    assert cookie_de(r, "criarce_sessao") is None


async def contar(con: Con, tabela: str) -> int:
    total: int = await con.fetchval(f"select count(*) from {tabela}")
    return total


# GET /auth/google


async def test_redireciona_ao_google_e_guarda_state_e_verifier_no_cookie(cliente: httpx.AsyncClient) -> None:
    r = await cliente.get("/auth/google")
    assert (r.status_code, r.headers["cache-control"]) == (302, "no-store")
    cookie = cookie_de(r, "criarce_oauth")
    assert cookie and cookie.endswith("; Path=/; Max-Age=600; HttpOnly; SameSite=Lax")
    dados = abrir(valor_de(cookie), SEGREDO, time.time())
    assert dados
    url = urlsplit(r.headers["location"])
    assert f"{url.scheme}://{url.netloc}{url.path}" == "https://accounts.google.com/o/oauth2/v2/auth"
    assert dict(parse_qsl(url.query)) == {
        "client_id": ENV["GOOGLE_CLIENT_ID"],
        "redirect_uri": ENV["GOOGLE_REDIRECT_URI"],
        "response_type": "code",
        "scope": "openid email profile",
        "state": dados.state,
        "code_challenge": google.desafio_de(dados.verifier),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }


async def test_iniciar_com_o_login_desativado_vai_para_a_jornada_sem_cookie(subir: Subir) -> None:
    r = await (await subir(AUTH_DESATIVADA="1")).get("/auth/google")
    assert (r.status_code, r.headers["location"]) == (302, "/jornada")
    assert "set-cookie" not in r.headers


@pytest.mark.parametrize(
    ("query", "destino"),
    [
        ("", ""),
        ("?destino=mentor", "mentor"),
        ("?destino=convite", "convite"),
        ("?destino=/mentor", ""),
        ("?destino=Convite", ""),
        ("?destino=https://exemplo.com", ""),
        ("?destino=//exemplo.com", ""),
        ("?destino=%0d%0aX", ""),
        ("?destino=outro&destino=mentor", ""),
    ],
)
async def test_iniciar_guarda_so_os_destinos_conhecidos(query: str, destino: str, cliente: httpx.AsyncClient) -> None:
    r = await cliente.get(f"/auth/google{query}")
    dados = abrir(valor_de(cookie_de(r, "criarce_oauth")), SEGREDO, time.time())
    assert dados and dados.destino == destino
    assert "destino" not in r.headers["location"]


# GET /auth/google/callback


@pytest.mark.parametrize("entrada", ["", "mentor"])
@pytest.mark.parametrize(
    ("tipo", "area"), [("startup", "/jornada"), ("mentor", "/mentor"), ("criarce", "/administracao")]
)
async def test_o_destino_vem_do_tipo_gravado_e_nao_da_tela_de_entrada(
    entrada: str, tipo: str, area: str, cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    await con.execute("insert into users (email, email_verified, tipo) values ($1, true, $2)", EMAIL, tipo)
    externo.respostas = google_responde()
    r = await pedir_valido(cliente, entrada)
    assert (r.status_code, r.headers["location"]) == (302, f"{ORIGEM}{area}")
    assert cookie_de(r, "criarce_sessao")


async def test_quem_veio_do_convite_volta_a_ele(cliente: httpx.AsyncClient, externo: Externo) -> None:
    externo.respostas = google_responde()
    r = await pedir_valido(cliente, "convite")
    assert (r.status_code, r.headers["location"]) == (302, f"{ORIGEM}/convite")
    assert cookie_de(r, "criarce_sessao")


@pytest.mark.parametrize("destino", ["//exemplo.com", "https://exemplo.com", "/planos"])
async def test_destino_fora_da_lista_no_cookie_nao_vira_endereco(
    destino: str, cliente: httpx.AsyncClient, externo: Externo
) -> None:
    externo.respostas = google_responde()
    assert (await pedir_valido(cliente, destino)).headers["location"] == f"{ORIGEM}/jornada"
    recusa = await pedir(cliente, "error=access_denied&state=estado", f"criarce_oauth={oauth(destino)}")
    conferir_erro_no_login(recusa, "cancelado")


@pytest.mark.parametrize(("destino", "tela"), [("mentor", "/entrar/mentor"), ("convite", "/convite")])
async def test_erro_volta_a_tela_de_origem(
    destino: str, tela: str, cliente: httpx.AsyncClient, externo: Externo
) -> None:
    recusa = await pedir(cliente, "error=access_denied&state=estado", f"criarce_oauth={oauth(destino)}")
    conferir_erro_no_login(recusa, "cancelado", tela)
    externo.respostas = google_responde({**PERFIL, "email_verified": False})
    conferir_erro_no_login(await pedir_valido(cliente, destino), "email", tela)
    externo.respostas = [httpx.Response(503)]
    fora = await pedir_valido(cliente, destino)
    assert fora.status_code == 502 and f'href="{tela}"' in fora.text


async def test_cria_usuario_vinculo_e_sessao_e_volta_para_o_app(
    cliente: httpx.AsyncClient, externo: Externo, con: Con, pool: Pool
) -> None:
    externo.respostas = google_responde()
    r = await pedir_valido(cliente)
    assert (r.status_code, r.headers["location"]) == (302, f"{ORIGEM}/jornada")
    conferir_oauth_limpo(r)
    sessao = cookie_de(r, "criarce_sessao")
    assert sessao and sessao.endswith("; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax")
    (usuario,) = await con.fetch("select id from users")
    assert await con.fetchval("select provider_account_id from oauth_accounts") == "sub-1"
    acesso = await acesso_da_sessao(pool, hash_token(valor_de(sessao)))
    assert acesso and acesso.usuario_id == usuario["id"]


async def test_em_https_os_cookies_saem_com_secure_e_o_prefixo_host(subir: Subir, externo: Externo) -> None:
    externo.respostas = google_responde()
    r = await pedir(await subir(**HTTPS), f"code={CODE}&state=estado", f"__Host-criarce_oauth={oauth()}")
    assert r.headers["location"] == "https://exemplo.com/jornada"
    cookies = r.headers.get_list("set-cookie")
    assert len(cookies) == 2
    for cookie in cookies:
        assert re.fullmatch(r"__Host-.*; Path=/;.*; Secure", cookie)


async def test_em_https_o_cookie_sem_o_prefixo_host_nao_vale(subir: Subir, externo: Externo) -> None:
    assert (await pedir_valido(await subir(**HTTPS))).status_code == 403
    assert externo.pedidos == []


async def test_troca_o_codigo_por_formulario_com_os_6_campos_e_consulta_o_perfil_com_o_token(
    cliente: httpx.AsyncClient, externo: Externo
) -> None:
    externo.respostas = google_responde()
    await pedir_valido(cliente)
    troca, consulta = externo.pedidos
    assert (troca.method, str(troca.url)) == ("POST", "https://oauth2.googleapis.com/token")
    assert troca.headers["content-type"] == "application/x-www-form-urlencoded"
    assert dict(parse_qsl(troca.content.decode())) == {
        "code": CODE,
        "client_id": ENV["GOOGLE_CLIENT_ID"],
        "client_secret": ENV["GOOGLE_CLIENT_SECRET"],
        "redirect_uri": ENV["GOOGLE_REDIRECT_URI"],
        "code_verifier": "verificador",
        "grant_type": "authorization_code",
    }
    assert (consulta.method, str(consulta.url)) == ("GET", "https://openidconnect.googleapis.com/v1/userinfo")
    assert consulta.headers["authorization"] == f"Bearer {TOKEN_GOOGLE}"
    for pedido in externo.pedidos:
        assert set(pedido.extensions["timeout"].values()) == {8}


@pytest.mark.parametrize(
    ("error", "erro"),
    [("access_denied", "cancelado"), ("server_error", "tente-novamente"), ("%0d%0aX", "tente-novamente")],
)
async def test_erro_do_google_volta_ao_login(
    error: str, erro: str, cliente: httpx.AsyncClient, externo: Externo
) -> None:
    conferir_erro_no_login(await pedir(cliente, f"error={error}&state=estado", f"criarce_oauth={oauth()}"), erro)
    assert externo.pedidos == []


@pytest.mark.parametrize("query", ["error=access_denied", "error=access_denied&state=outro!"])
async def test_erro_do_google_sem_o_state_responde_403_e_nao_apaga_o_cookie_do_login_em_andamento(
    query: str, cliente: httpx.AsyncClient
) -> None:
    r = await pedir(cliente, query, f"criarce_oauth={oauth()}")
    assert r.status_code == 403 and "set-cookie" not in r.headers


@pytest.mark.parametrize(
    ("query", "com_cookie"),
    [
        (f"code={CODE}&state=estado", False),
        (f"code={CODE}", True),
        (f"code={CODE}&state=outro!", True),
        (f"code={CODE}&state=x", True),
        (f"code={CODE}&state=%ED%A0%80", True),
        (f"code={CODE}&state=outro!&state=estado", True),
    ],
    ids=["sem cookie", "sem state", "state diferente", "state de outro tamanho", "state ilegível", "state repetido"],
)
async def test_sem_state_valido_responde_403_sem_chamar_o_google_sem_gravar_e_sem_apagar_o_cookie(
    query: str, com_cookie: bool, cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    r = await pedir(cliente, query, f"criarce_oauth={oauth()}" if com_cookie else None)
    assert r.status_code == 403
    assert r.headers["content-type"] == "text/html; charset=utf-8"
    assert r.headers["cache-control"] == "no-store"
    assert 'href="/entrar"' in r.text
    assert "set-cookie" not in r.headers
    assert externo.pedidos == []
    assert await contar(con, "users") == 0


async def test_com_state_valido_e_sem_code_responde_403_e_consome_o_cookie(
    cliente: httpx.AsyncClient, externo: Externo
) -> None:
    r = await pedir(cliente, "state=estado", f"criarce_oauth={oauth()}")
    assert r.status_code == 403
    conferir_oauth_limpo(r)
    assert externo.pedidos == []


async def test_codigo_ja_usado_pede_nova_tentativa(cliente: httpx.AsyncClient, externo: Externo) -> None:
    externo.respostas = [resposta({"error": "invalid_grant", "error_description": CODE}, 400)]
    conferir_erro_no_login(await pedir_valido(cliente), "tente-novamente")


@pytest.mark.parametrize("verificado", [{"email_verified": v} for v in (False, "true", 1, None)] + [{}])
async def test_email_nao_verificado_e_recusado_sem_gravar(
    verificado: dict[str, Any], cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    sem = {k: v for k, v in PERFIL.items() if k != "email_verified"}
    externo.respostas = google_responde({**sem, **verificado})
    conferir_erro_no_login(await pedir_valido(cliente), "email")
    assert await contar(con, "users") == 0


async def test_email_ja_ligado_a_outra_conta_google_volta_com_erro_conta_sem_sessao(
    cliente: httpx.AsyncClient, externo: Externo, con: Con
) -> None:
    externo.respostas = google_responde()
    await pedir_valido(cliente)
    await con.execute("delete from sessoes")
    externo.respostas = google_responde({**PERFIL, "sub": "sub-2"})
    conferir_erro_no_login(await pedir_valido(cliente), "conta")
    assert await contar(con, "sessoes") == 0
    assert await contar(con, "oauth_accounts") == 1


RECUSADA = {"error": "invalid_client", "error_description": ENV["GOOGLE_CLIENT_SECRET"]}


@pytest.mark.parametrize(
    ("respostas", "motivo"),
    [
        ([httpx.ConnectError(f"falhou {CODE}")], "token, ConnectError"),
        ([httpx.ReadTimeout("tempo")], "token, ReadTimeout"),
        ([httpx.Response(503)], "token, status 503"),
        ([(401, RECUSADA)], "token, status 401 invalid_client"),
        ([(400, {"error": TOKEN_GOOGLE})], "token, status 400"),
        ([httpx.Response(302, headers={"location": "https://exemplo.com"})], "token, status 302"),
        ([httpx.Response(200, text=TOKEN_GOOGLE)], "token, formato inesperado"),
        ([(200, {**TOKENS, "access_token": "\ud800"})], "token, formato inesperado"),
        ([(200, TOKENS), (200, {"sub": "sub-1", "email_verified": True})], "userinfo, formato inesperado"),
        ([(200, TOKENS), (200, {**PERFIL, "name": "\ud800"})], "userinfo, formato inesperado"),
        ([(200, TOKENS), (401, {})], "userinfo, status 401"),
    ],
    ids=[
        "falha de rede",
        "tempo esgotado",
        "5xx",
        "credencial recusada",
        "erro desconhecido",
        "redirecionamento",
        "não é JSON",
        "token com surrogate solto",
        "perfil sem e-mail",
        "nome com surrogate solto",
        "perfil recusado",
    ],
)
async def test_falha_do_google_responde_502_e_registra_o_motivo(
    respostas: list[Any],
    motivo: str,
    cliente: httpx.AsyncClient,
    externo: Externo,
    con: Con,
    caplog: pytest.LogCaptureFixture,
) -> None:
    # `json=` do httpx recusa surrogate: o Google o mandaria escapado.
    externo.respostas = [httpx.Response(r[0], text=json.dumps(r[1])) if isinstance(r, tuple) else r for r in respostas]
    r = await pedir_valido(cliente)
    assert r.status_code == 502 and 'href="/entrar"' in r.text
    conferir_oauth_limpo(r)
    assert registros(caplog) == [f"Falha ao falar com o Google: {motivo}"]
    assert await contar(con, "users") == 0


async def test_resposta_que_chega_aos_poucos_nao_passa_do_tempo_total(
    subir: Subir, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    async def lento(_: httpx.Request) -> httpx.Response:
        await asyncio.sleep(5)
        return httpx.Response(200)

    cliente = await subir()
    transporte = cliente._transport
    assert isinstance(transporte, httpx.ASGITransport)
    monkeypatch.setattr(google, "TEMPO_LIMITE_S", 0.05)
    async with httpx.AsyncClient(transport=httpx.MockTransport(lento)) as http:
        transporte.app.state.http = http  # type: ignore[attr-defined]
        assert (await pedir_valido(cliente)).status_code == 502
    assert registros(caplog) == ["Falha ao falar com o Google: token, TimeoutError"]


async def test_callback_com_o_banco_fora_do_ar_responde_503_sem_sessao(
    subir: Subir, externo: Externo, caplog: pytest.LogCaptureFixture
) -> None:
    externo.respostas = google_responde()
    r = await pedir_valido(await subir(DATABASE_URL=FORA_DO_AR))
    assert r.status_code == 503 and 'href="/entrar"' in r.text
    conferir_oauth_limpo(r)
    assert cookie_de(r, "criarce_sessao") is None
    assert len(registros(caplog)) == 1 and registros(caplog)[0].startswith("Banco de dados indisponível {'name': ")


async def test_callback_com_falha_de_consulta_responde_500_e_registra_so_codigo_e_nome(
    cliente: httpx.AsyncClient, externo: Externo, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    # O Postgres recusa o byte nulo em texto.
    externo.respostas = google_responde({**PERFIL, "name": "Ana\0"})
    r = await pedir_valido(cliente)
    assert r.status_code == 500 and 'href="/entrar"' in r.text
    conferir_oauth_limpo(r)
    assert cookie_de(r, "criarce_sessao") is None
    assert registros(caplog) == ["Erro inesperado no login {'name': 'CharacterNotInRepertoireError', 'code': '22021'}"]
    assert await contar(con, "users") == 0


async def test_callback_com_o_login_desativado_responde_404(subir: Subir) -> None:
    r = await pedir_valido(await subir(AUTH_DESATIVADA="1"))
    assert (r.status_code, r.content, r.headers["cache-control"]) == (404, b"", "no-store")


# POST /auth/logout


@pytest.mark.parametrize("origem", [{"origin": "https://sub.exemplo.com"}, {}], ids=["de outra origem", "sem Origin"])
async def test_sair_sem_a_origem_do_app_responde_403_e_nao_encerra_a_sessao(
    origem: dict[str, str],
    cliente: httpx.AsyncClient,
    pool: Pool,
    ana: UUID,
    token_ana: str,
    sessao_ana: dict[str, str],
) -> None:
    r = await cliente.post("/auth/logout", headers={**origem, **sessao_ana})
    assert r.status_code == 403 and "set-cookie" not in r.headers
    acesso = await acesso_da_sessao(pool, hash_token(token_ana))
    assert acesso and acesso.usuario_id == ana


async def test_sair_encerra_a_sessao_no_banco_e_limpa_o_cookie(
    cliente: httpx.AsyncClient, pool: Pool, token_ana: str, sessao_ana: dict[str, str]
) -> None:
    r = await cliente.post("/auth/logout", headers={"origin": ORIGEM, **sessao_ana})
    assert (r.status_code, r.headers["cache-control"]) == (204, "no-store")
    assert r.headers["set-cookie"] == "criarce_sessao=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"
    assert await acesso_da_sessao(pool, hash_token(token_ana)) is None


async def test_sair_sem_cookie_ou_com_o_login_desativado_responde_204(cliente: httpx.AsyncClient, subir: Subir) -> None:
    assert (await cliente.post("/auth/logout", headers={"origin": ORIGEM})).status_code == 204
    desativado = await subir(AUTH_DESATIVADA="1")
    assert (await desativado.post("/auth/logout", headers={"cookie": "criarce_sessao=x"})).status_code == 204


async def test_sair_com_o_banco_fora_do_ar_responde_503_e_mantem_o_cookie(subir: Subir) -> None:
    cliente = await subir(DATABASE_URL=FORA_DO_AR)
    r = await cliente.post("/auth/logout", headers={"origin": ORIGEM, "cookie": "criarce_sessao=x"})
    assert (r.status_code, r.headers["cache-control"]) == (503, "no-store")
    assert "set-cookie" not in r.headers


async def test_sair_com_falha_de_consulta_responde_500_mantem_o_cookie_e_registra_so_codigo_e_nome(
    cliente: httpx.AsyncClient, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    await con.execute("alter table sessoes rename to sessoes_fora")
    r = await cliente.post("/auth/logout", headers={"origin": ORIGEM, "cookie": "criarce_sessao=x"})
    assert (r.status_code, r.json()) == (500, {"erro": "Não foi possível sair. Tente novamente em instantes."})
    assert r.headers["cache-control"] == "no-store" and "set-cookie" not in r.headers
    assert registros(caplog) == ["Erro inesperado no logout {'name': 'UndefinedTableError', 'code': '42P01'}"]


# Conta


async def test_conta_devolve_tipo_nome_e_situacao(
    cliente: httpx.AsyncClient, con: Con, bearer_ana: dict[str, str]
) -> None:
    r = await cliente.get("/api/conta", headers=bearer_ana)
    assert (r.status_code, r.json()) == (200, {"tipo": "startup", "nome": None, "ativo": True})
    await con.execute("update users set tipo = 'mentor', name = 'Ana'")
    r = await cliente.get("/api/conta", headers=bearer_ana)
    assert r.json() == {"tipo": "mentor", "nome": "Ana", "ativo": True}


async def test_conta_encerrada_recebe_403_e_le_a_propria_conta(
    cliente: httpx.AsyncClient, con: Con, bearer_ana: dict[str, str]
) -> None:
    await con.execute("update users set acesso_encerrado_em = now()")
    r = await cliente.get("/api/plans", headers=bearer_ana)
    assert (r.status_code, r.json()) == (403, {"erro": "Esta conta não está ativa."})
    r = await cliente.get("/api/conta", headers=bearer_ana)
    assert (r.status_code, r.json()) == (200, {"tipo": "startup", "nome": None, "ativo": False})


async def test_sem_sessao_401(cliente: httpx.AsyncClient) -> None:
    r = await cliente.get("/api/conta")
    assert (r.status_code, r.json()) == (401, {"erro": "Entre para continuar."})


async def test_banco_fora_do_ar_503(subir: Subir) -> None:
    token = emitir_token(Acesso(uuid4(), "ab" * 32), SEGREDO, datetime.now(UTC))
    fora = await subir(DATABASE_URL=FORA_DO_AR)
    assert (await fora.get("/api/conta", headers={"authorization": f"Bearer {token}"})).status_code == 503


async def test_login_desativado_404(subir: Subir) -> None:
    r = await (await subir(AUTH_DESATIVADA="1")).get("/api/conta")
    assert (r.status_code, r.json()) == (404, {"erro": "Não encontrado."})
