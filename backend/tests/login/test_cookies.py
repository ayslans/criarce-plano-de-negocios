"""`cookies.test.ts` e `pkce.test.ts` portados."""

import re

import pytest
from starlette.requests import Request

from criarce.login.cookies import Cookie, DadosOAuth, abrir, assinar, ler_cookie, montar_cookie, nome_do_cookie
from criarce.login.google import desafio_de, gerar_pkce, gerar_state

SEGREDO = "segredo-de-teste"
DADOS = DadosOAuth("s", "v")


def pedido(*cookies: str) -> Request:
    return Request({"type": "http", "headers": [(b"cookie", c.encode("latin-1")) for c in cookies]})


def test_cookie_assinado_abre_e_adulterado_com_outro_segredo_ou_apos_600_s_devolve_none() -> None:
    v = assinar(DADOS, SEGREDO, 0)
    assert abrir(v, SEGREDO, 599) == DADOS
    assert abrir(v, SEGREDO, 601) is None
    assert abrir(v + "x", SEGREDO, 0) is None
    assert abrir(v, "outro-segredo", 0) is None
    assert abrir(None, SEGREDO, 0) is None


# Um login iniciado antes da atualização, sem o campo `destino`, termina no servidor novo.
def test_abre_o_cookie_anterior_sem_o_destino() -> None:
    v = "eyJzdGF0ZSI6InMiLCJ2ZXJpZmllciI6InYiLCJleHBpcmEiOjYwMDAwMH0.w4LgVlXb813FUp3j4Y2-_9tpoCXtrM9NywND3bwK3rg"
    assert abrir(v, SEGREDO, 0) == DADOS
    assert DADOS.destino == ""


def test_o_destino_vai_no_cookie_assinado() -> None:
    dados = DadosOAuth("s", "v", "convite")
    assert abrir(assinar(dados, SEGREDO, 0), SEGREDO, 0) == dados


def test_valor_malformado_devolve_none_sem_lancar() -> None:
    dados, assinatura = assinar(DADOS, SEGREDO, 0).split(".")
    ruins = ["", ".", "abc", dados, f"{dados}.", f"x{dados}.{assinatura}", f"{dados}.{assinatura}.x"]
    for ruim in [*ruins, f"{dados}.{'é' * 43}"]:
        assert abrir(ruim, SEGREDO, 0) is None


def test_em_https_os_nomes_levam_o_prefixo_host() -> None:
    assert [nome_do_cookie("sessao", False), nome_do_cookie("oauth", False)] == ["criarce_sessao", "criarce_oauth"]
    assert [nome_do_cookie("sessao", True), nome_do_cookie("oauth", True)] == [
        "__Host-criarce_sessao",
        "__Host-criarce_oauth",
    ]


def test_montar_cookie_usa_path_e_secure_so_quando_pedido() -> None:
    oauth = montar_cookie("oauth", "b", max_age=600, seguro=False)
    assert oauth == "criarce_oauth=b; Path=/; Max-Age=600; HttpOnly; SameSite=Lax"
    sessao = montar_cookie("sessao", "b", max_age=0, seguro=True)
    assert sessao == "__Host-criarce_sessao=b; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure"


def test_ler_cookie_acha_pelo_nome_exato() -> None:
    p = pedido("xcriarce_sessao=1; criarce_sessao=2=3; b=4")
    assert ler_cookie(p, "sessao", False) == "2=3"
    assert ler_cookie(p, "oauth", False) is None
    assert ler_cookie(p, "sessao", True) is None
    assert ler_cookie(pedido(), "sessao", False) is None


@pytest.mark.parametrize("cookies", [["criarce_sessao=a; criarce_sessao=b"], ["criarce_sessao=a", "criarce_sessao=b"]])
def test_ler_cookie_recusa_o_nome_repetido_sinal_de_cookie_plantado(cookies: list[str]) -> None:
    assert ler_cookie(pedido(*cookies), "sessao", False) is None


# O navegador não vê o prefixo `__Host-` neste nome e aceita o cookie de um subdomínio irmão.
@pytest.mark.parametrize("cookie", ["sessao", "oauth"])
@pytest.mark.parametrize("espaco", ["\x85", "\xa0", "\x1c", "\x1f", "\x0b"])
def test_ler_cookie_ignora_nome_precedido_de_espaco_que_o_protocolo_nao_preve(cookie: Cookie, espaco: str) -> None:
    nome = nome_do_cookie(cookie, True)
    plantado = f"{espaco}{nome}=do-atacante"
    assert ler_cookie(pedido(plantado), cookie, True) is None
    assert ler_cookie(pedido(f"a=1; {plantado}"), cookie, True) is None
    assert ler_cookie(pedido(f"{plantado}; \t{nome}=da-vitima \t"), cookie, True) == "da-vitima"
    assert ler_cookie(pedido(f"{nome}=da-vitima; {plantado}"), cookie, True) == "da-vitima"


def test_state_tem_64_hex_e_o_challenge_confere_com_o_vetor_da_rfc_7636() -> None:
    assert re.fullmatch("[0-9a-f]{64}", gerar_state())
    verifier, challenge = gerar_pkce()
    assert re.fullmatch("[A-Za-z0-9_-]{43,128}", verifier)
    assert challenge == desafio_de(verifier)
    esperado = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    assert desafio_de("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") == esperado
