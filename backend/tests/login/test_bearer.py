"""Troca do cookie pelo Bearer e a dependência `AcessoAtual`, com os casos de `com-usuario.test.ts`."""

import hmac
import re
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import ANY
from uuid import UUID, uuid4

import httpx
import jwt
import pytest

from criarce.erros import ErroOperacional
from criarce.login import dependencias
from criarce.login.bearer import emitir_token, ler_token
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso

from .conftest import FORA_DO_AR, ORIGEM, SEGREDO, Con, Subir, registros

CHAVE = hmac.digest(SEGREDO.encode(), b"criarce|bearer|v1", "sha256")
AGORA = datetime.now(UTC)
ENTRE = {"erro": "Entre para continuar."}
SEM_ACESSO = {"erro": "Não foi possível confirmar seu acesso. Tente novamente em instantes."}


def bearer(token: str) -> dict[str, str]:
    return {"authorization": f"Bearer {token}"}


def conferir_401(r: httpx.Response) -> None:
    assert (r.status_code, r.json()) == (401, ENTRE)
    assert r.headers["www-authenticate"] == "Bearer"
    assert r.headers["cache-control"] == "no-store"


# Troca do cookie


async def test_troca_cookie_por_bearer(cliente: httpx.AsyncClient, sessao_ana: dict[str, str], ana: UUID) -> None:
    r = await cliente.post("/auth/token", headers={"origin": ORIGEM, **sessao_ana})
    assert r.json() == {"access_token": ANY, "token_type": "bearer", "expires_in": 600, "conta": str(ana)}
    assert r.headers["cache-control"] == "no-store"


@pytest.mark.parametrize(
    "mudanca",
    ["tipo = 'mentor'", "tipo = 'criarce'", "acesso_encerrado_em = now()"],
    ids=["mentor", "criarce", "encerrada"],
)
async def test_token_vale_para_toda_conta(
    mudanca: str, cliente: httpx.AsyncClient, con: Con, sessao_ana: dict[str, str]
) -> None:
    await con.execute(f"update users set {mudanca}")
    assert (await cliente.post("/auth/token", headers={"origin": ORIGEM, **sessao_ana})).status_code == 200


@pytest.mark.parametrize("origem", [{}, {"origin": "https://sub.exemplo.com"}, {"origin": "null"}])
async def test_token_sem_origem_do_app_e_recusado(
    origem: dict[str, str], cliente: httpx.AsyncClient, sessao_ana: dict[str, str]
) -> None:
    r = await cliente.post("/auth/token", headers={**origem, **sessao_ana})
    assert (r.status_code, r.json()) == (403, {"erro": "Origem não permitida."})


async def test_origem_repetida_e_recusada(cliente: httpx.AsyncClient, sessao_ana: dict[str, str]) -> None:
    cabecalhos = [*sessao_ana.items(), ("origin", ORIGEM), ("origin", "https://sub.exemplo.com")]
    assert (await cliente.post("/auth/token", headers=cabecalhos)).status_code == 403


@pytest.mark.parametrize("cookie", [None, "criarce_sessao=desconhecido", "criarce_sessao=", "criarce_sessao=\xff"])
async def test_token_sem_sessao_valida_responde_401(cookie: str | None, cliente: httpx.AsyncClient) -> None:
    extra = {"cookie": cookie.encode("latin-1")} if cookie else {}
    conferir_401(await cliente.post("/auth/token", headers={"origin": ORIGEM, **extra}))


async def test_token_recusa_cookie_de_sessao_repetido(cliente: httpx.AsyncClient, token_ana: str) -> None:
    cookie = f"criarce_sessao=plantado; criarce_sessao={token_ana}"
    conferir_401(await cliente.post("/auth/token", headers={"origin": ORIGEM, "cookie": cookie}))


async def test_token_com_o_login_desativado_responde_204(subir: Subir) -> None:
    r = await (await subir(AUTH_DESATIVADA="1")).post("/auth/token")
    assert (r.status_code, r.content) == (204, b"")


async def test_token_com_o_banco_fora_do_ar_responde_503(subir: Subir) -> None:
    cabecalhos = {"origin": ORIGEM, "cookie": "criarce_sessao=x"}
    r = await (await subir(DATABASE_URL=FORA_DO_AR)).post("/auth/token", headers=cabecalhos)
    assert (r.status_code, r.headers["cache-control"]) == (503, "no-store")


async def test_origem_ignora_porta_padrao_e_maiusculas_da_configuracao(subir: Subir) -> None:
    https = "https://Exemplo.com:443"
    cliente = await subir(APP_FRONTEND_URL=f"{https}/planos", GOOGLE_REDIRECT_URI=f"{https}/auth/google/callback")
    conferir_401(await cliente.post("/auth/token", headers={"origin": "https://exemplo.com"}))


# Formato do token


def test_o_token_tem_os_campos_da_especificacao() -> None:
    acesso = Acesso(uuid4(), "ab" * 32)
    token = emitir_token(acesso, SEGREDO, AGORA)
    assert jwt.get_unverified_header(token) == {"alg": "HS256", "typ": "JWT"}
    conteudo = jwt.decode(token, CHAVE, algorithms=["HS256"], audience="criarce-api", issuer="criarce")
    iat = int(AGORA.timestamp())
    esperado = {"iss": "criarce", "aud": "criarce-api", "sub": str(acesso.usuario_id), "sid": acesso.sessao_hash}
    assert conteudo == {**esperado, "iat": iat, "exp": iat + 600}
    assert ler_token(token, SEGREDO, AGORA) == acesso
    assert ler_token(token, SEGREDO, AGORA + timedelta(seconds=598)) == acesso
    assert ler_token(token, SEGREDO, AGORA + timedelta(seconds=600)) is None


# A dependência


async def test_com_bearer_a_rota_recebe_o_id_do_usuario_e_o_hash_da_sessao(
    cliente: httpx.AsyncClient, ana: UUID, token_ana: str, bearer_ana: dict[str, str]
) -> None:
    r = await cliente.get("/api/eu-teste", headers=bearer_ana)
    esperado = {"usuario_id": str(ana), "sessao_hash": hash_token(token_ana), "tipo": "startup", "encerrado": False}
    assert r.json() == {"acesso": esperado}
    assert r.headers["cache-control"] == "no-store"


async def test_mudar_o_tipo_no_banco_vale_no_pedido_seguinte_com_o_mesmo_token(
    cliente: httpx.AsyncClient, con: Con, bearer_ana: dict[str, str]
) -> None:
    async def codigos() -> tuple[int, int]:
        mentor = await cliente.get("/api/mentor-teste", headers=bearer_ana)
        criarce = await cliente.get("/api/criarce-teste", headers=bearer_ana)
        return mentor.status_code, criarce.status_code

    assert await codigos() == (403, 403)
    await con.execute("update users set tipo = 'mentor'")
    assert await codigos() == (200, 403)
    await con.execute("update users set tipo = 'criarce'")
    assert await codigos() == (403, 200)
    r = await cliente.get("/api/mentor-teste", headers=bearer_ana)
    assert r.json() == {"erro": "Sua conta não tem acesso a esta área."}


@pytest.mark.parametrize("tipo", ["mentor", "criarce"])
async def test_acesso_encerrado_vale_antes_do_tipo(
    tipo: str, cliente: httpx.AsyncClient, con: Con, bearer_ana: dict[str, str]
) -> None:
    await con.execute("update users set tipo = $1, acesso_encerrado_em = now()", tipo)
    for rota in ("/api/mentor-teste", "/api/criarce-teste"):
        r = await cliente.get(rota, headers=bearer_ana)
        assert (r.status_code, r.json()) == (403, {"erro": "Esta conta não está ativa."})


@pytest.mark.parametrize("rota", ["/api/mentor-teste", "/api/criarce-teste"])
async def test_rota_de_mentor_ou_criarce_com_o_login_desativado_404(rota: str, subir: Subir) -> None:
    r = await (await subir(AUTH_DESATIVADA="1")).get(rota)
    assert (r.status_code, r.json()) == (404, {"erro": "Não encontrado."})


async def test_cookie_sozinho_nao_abre_a_api(cliente: httpx.AsyncClient, sessao_ana: dict[str, str]) -> None:
    conferir_401(await cliente.get("/api/eu-teste", headers=sessao_ana))


async def test_sair_invalida_o_bearer_na_hora(
    cliente: httpx.AsyncClient, sessao_ana: dict[str, str], bearer_ana: dict[str, str]
) -> None:
    assert (await cliente.post("/auth/logout", headers={"origin": ORIGEM, **sessao_ana})).status_code == 204
    conferir_401(await cliente.get("/api/eu-teste", headers=bearer_ana))


async def test_sessao_expirada_invalida_o_bearer(
    cliente: httpx.AsyncClient, con: Con, bearer_ana: dict[str, str]
) -> None:
    await con.execute("update sessoes set expira_em = now() - interval '1 second'")
    conferir_401(await cliente.get("/api/eu-teste", headers=bearer_ana))


@pytest.mark.parametrize(
    "caso",
    [
        "valido",
        "vencido",
        "assinado_com_outra_chave",
        "assinado_com_session_secret_puro",
        "alg_none",
        "outro_algoritmo",
        "sem_sid",
        "sem_sub",
        "sem_exp",
        "sem_aud",
        "sem_iss",
        "outra_audiencia",
        "outro_emissor",
        "sub_que_nao_e_uuid",
        "sessao_de_outra_pessoa",
        "adulterado",
    ],
)
async def test_bearer_invalido(
    caso: str, cliente: httpx.AsyncClient, con: Con, ana: UUID, token_ana: str, recwarn: Any
) -> None:
    bia = await con.fetchval("insert into users (email) values ('bia@exemplo.com') returning id")
    iat = int(AGORA.timestamp())
    base: dict[str, Any] = {
        "iss": "criarce",
        "aud": "criarce-api",
        "sub": str(ana),
        "sid": hash_token(token_ana),
        "iat": iat,
        "exp": iat + 600,
    }

    def assinar(chave: bytes = CHAVE, alg: str = "HS256", **troca: Any) -> str:
        conteudo = {k: v for k, v in {**base, **troca}.items() if v is not None}
        return jwt.encode(conteudo, chave, algorithm=alg)

    tokens = {
        "valido": assinar(),
        "vencido": assinar(iat=iat - 700, exp=iat - 100),
        "assinado_com_outra_chave": assinar(b"x" * 32),
        "assinado_com_session_secret_puro": assinar(SEGREDO.encode()),
        "alg_none": jwt.encode(base, None, algorithm="none"),
        "outro_algoritmo": assinar(alg="HS512"),
        **{f"sem_{campo}": assinar(**{campo: None}) for campo in ("sid", "sub", "exp", "aud", "iss")},
        "outra_audiencia": assinar(aud="outra"),
        "outro_emissor": assinar(iss="outro"),
        "sub_que_nao_e_uuid": assinar(sub="ana"),
        "sessao_de_outra_pessoa": assinar(sub=str(bia)),
        "adulterado": assinar().replace(".", ".x", 1),
    }
    r = await cliente.get("/api/eu-teste", headers=bearer(tokens[caso]))
    if caso == "valido":  # sem isto, uma chave errada no próprio teste deixaria todos os outros verdes
        assert r.status_code == 200
        return
    conferir_401(r)


@pytest.mark.parametrize("valor", ["", "Bearer", "Bearer ", "Bearer a.b", "Bearer \xff", "Basic YTpi", "x" * 5000])
async def test_cabecalho_malformado_responde_401(valor: str, cliente: httpx.AsyncClient) -> None:
    conferir_401(await cliente.get("/api/eu-teste", headers={"authorization": valor.encode("latin-1")}))


# com-usuario.test.ts


@pytest.mark.parametrize("cabecalhos", [{}, bearer("token-desconhecido")])
async def test_sem_token_valido_responde_401_e_nao_roda_a_tarefa(
    cabecalhos: dict[str, str], cliente: httpx.AsyncClient
) -> None:
    conferir_401(await cliente.get("/api/eu-teste", headers=cabecalhos))


@pytest.mark.parametrize("origem", [{"origin": "https://sub.exemplo.com"}, {}], ids=["de outra origem", "sem Origin"])
async def test_escrita_sem_a_origem_do_app_responde_403_e_nao_roda_a_tarefa(
    origem: dict[str, str], cliente: httpx.AsyncClient, bearer_ana: dict[str, str]
) -> None:
    for metodo in ("POST", "PATCH", "DELETE"):
        r = await cliente.request(metodo, "/api/eu-teste", headers={**origem, **bearer_ana})
        assert (r.status_code, r.json()) == (403, {"erro": "Origem não permitida."})
        assert r.headers["cache-control"] == "no-store"
        r = await cliente.request(metodo, "/api/eu-teste", headers={"origin": ORIGEM, **bearer_ana})
        assert r.status_code == 200


async def test_leitura_nao_exige_origin(cliente: httpx.AsyncClient, bearer_ana: dict[str, str]) -> None:
    assert (await cliente.get("/api/eu-teste", headers=bearer_ana)).status_code == 200


async def test_com_o_login_desativado_a_tarefa_recebe_none(subir: Subir) -> None:
    r = await (await subir(AUTH_DESATIVADA="1")).get("/api/eu-teste")
    assert r.json() == {"acesso": None}


async def test_com_o_banco_inalcancavel_responde_503_e_nao_roda_a_tarefa(subir: Subir) -> None:
    token = emitir_token(Acesso(uuid4(), "ab" * 32), SEGREDO, datetime.now(UTC))
    r = await (await subir(DATABASE_URL=FORA_DO_AR)).get("/api/eu-teste", headers=bearer(token))
    assert (r.status_code, r.headers["cache-control"]) == (503, "no-store")


async def test_falha_na_leitura_da_sessao_responde_500_sem_levar_o_hash_do_token_ao_log(
    cliente: httpx.AsyncClient,
    con: Con,
    token_ana: str,
    sessao_ana: dict[str, str],
    bearer_ana: dict[str, str],
    caplog: pytest.LogCaptureFixture,
) -> None:
    await con.execute("alter table sessoes rename to sessoes_fora")
    linha = "Erro inesperado ao ler a sessão {'name': 'UndefinedTableError', 'code': '42P01'}"
    for r in (
        await cliente.get("/api/eu-teste", headers=bearer_ana),
        await cliente.post("/auth/token", headers={"origin": ORIGEM, **sessao_ana}),
    ):
        assert (r.status_code, r.json(), r.headers["cache-control"]) == (500, SEM_ACESSO, "no-store")
    assert registros(caplog) == [linha, linha]
    assert hash_token(token_ana) not in caplog.text


async def test_erro_operacional_na_leitura_da_sessao_leva_a_causa_ao_log_e_nao_a_resposta(
    cliente: httpx.AsyncClient,
    bearer_ana: dict[str, str],
    caplog: pytest.LogCaptureFixture,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def falhar(*_: object) -> None:
        raise ErroOperacional("Falta a senha do login criarce_app.")

    monkeypatch.setattr(dependencias, "acesso_da_sessao", falhar)
    r = await cliente.get("/api/eu-teste", headers=bearer_ana)
    assert (r.status_code, r.json()) == (500, SEM_ACESSO)
    assert len(registros(caplog)) == 1 and "Falta a senha do login criarce_app." in caplog.text


async def test_erro_da_propria_tarefa_nao_vira_erro_de_sessao(
    cliente: httpx.AsyncClient, bearer_ana: dict[str, str], caplog: pytest.LogCaptureFixture
) -> None:
    r = await cliente.get("/api/falha-teste", headers=bearer_ana)
    assert r.status_code == 500 and r.json() != SEM_ACESSO
    assert registros(caplog) == ["Erro inesperado {'name': 'RuntimeError'}"]


# O redirecionamento automático do Starlette usaria o Host do pedido e repetiria a consulta.
async def test_barra_no_fim_nao_redireciona(cliente: httpx.AsyncClient) -> None:
    r = await cliente.get("/auth/google/callback/?code=x")
    assert r.status_code == 404 and "location" not in r.headers


def test_o_segredo_da_sessao_nao_aparece_no_token() -> None:
    assert not re.search(SEGREDO, emitir_token(Acesso(uuid4(), "ab" * 32), SEGREDO, AGORA))
