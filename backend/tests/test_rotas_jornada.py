"""Rotas `/api/jornada`: perfil e trilha de cada conta."""

import logging
from typing import Any

import httpx
import pytest
from conftest import Cliente, Con, Entrar, Subir, tabela

from criarce.banco import Pool
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta
from criarce.seguranca.envelope import abrir_json, selar_json

FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
VAZIA = {"jornada": None, "nomeSugerido": None}
PERFIL = {
    "nome": "Marina Lopes",
    "startup": "Horta Viva",
    "papel": "Fundadora",
    "cidade": "Sobral",
    "telefone": "(88) 90000-0000",
    "maiorDeIdade": True,
}
JORNADA = {"perfil": PERFIL, "trilha": "ideacao"}
SIGILOSOS = [valor for valor in PERFIL.values() if isinstance(valor, str)]
INVALIDO = (400, {"erro": "Pedido inválido."})
FALHA = (500, {"erro": "Não foi possível concluir a operação. Tente novamente em instantes."})


@pytest.fixture
async def ana(entrar: Entrar) -> Cliente:
    return (await entrar("ana@exemplo.com"))[0]


def resposta(r: httpx.Response) -> tuple[int, Any]:
    assert r.headers["cache-control"] == "no-store"
    assert r.headers["content-type"] == "application/json"
    return r.status_code, r.json()


async def ler(cliente: Cliente) -> tuple[int, Any]:
    return resposta(await cliente.http.get("/api/jornada", headers=cliente.headers))


# Sem `Idempotency-Key`, que esta rota não pede.
async def gravar(cliente: Cliente, corpo: Any) -> tuple[int, Any]:
    return resposta(await cliente.gravar("PUT", "/api/jornada", corpo, None))


def com(**campos: Any) -> dict[str, Any]:
    return {**JORNADA, "perfil": {**PERFIL, **campos}}


def sem(campo: str) -> dict[str, Any]:
    return {**JORNADA, "perfil": {k: v for k, v in PERFIL.items() if k != campo}}


async def test_quem_ainda_nao_gravou_le_jornada_nula(ana: Cliente) -> None:
    assert await ler(ana) == (200, VAZIA)


async def test_o_que_foi_gravado_volta_igual_e_a_troca_substitui_tudo(ana: Cliente) -> None:
    assert await gravar(ana, JORNADA) == (200, JORNADA)
    assert await ler(ana) == (200, {"jornada": JORNADA, "nomeSugerido": None})
    outra = {"perfil": {**PERFIL, "cidade": "Crato", "telefone": ""}, "trilha": None}
    assert await gravar(ana, outra) == (200, outra)
    assert await ler(ana) == (200, {"jornada": outra, "nomeSugerido": None})


async def test_repetir_o_pedido_mantem_uma_linha_e_o_mesmo_conteudo(ana: Cliente, con: Con) -> None:
    for _ in range(2):
        assert await gravar(ana, JORNADA) == (200, JORNADA)
    (linha,) = await tabela(con, "entities.jornadas")
    assert linha["updated_at"] > linha["created_at"]
    assert (await ler(ana))[1]["jornada"] == JORNADA


async def test_com_o_login_desativado_le_e_grava_sem_nome_sugerido(subir: Subir) -> None:
    api = Cliente(await subir(AUTH_DESATIVADA="1"))
    assert await ler(api) == (200, VAZIA)
    assert await gravar(api, JORNADA) == (200, JORNADA)
    assert await ler(api) == (200, {"jornada": JORNADA, "nomeSugerido": None})


@pytest.mark.parametrize(
    ("campo", "enviado", "gravado"),
    [
        ("nome", " \ufeff" + "a" * 120 + "\u00a0", "a" * 120),
        ("startup", "🚀" * 120, "🚀" * 120),
        ("papel", " " + "a" * 80 + " ", "a" * 80),
        ("cidade", "a" * 80, "a" * 80),
        ("telefone", " (88) 3000-0000 ", "(88) 3000-0000"),
        ("telefone", "88900000000", "88900000000"),
        ("telefone", "  ", ""),
        ("telefone", " 88" + " " * 20 + "30000000 ", "88" + " " * 20 + "30000000"),
        # Um surrogate solto volta como veio, como nos planos.
        ("nome", "a\ud800b", "a\ud800b"),
    ],
)
async def test_textos_sao_aparados_antes_do_limite(campo: str, enviado: str, gravado: str, ana: Cliente) -> None:
    assert await gravar(ana, com(**{campo: enviado})) == (200, com(**{campo: gravado}))
    assert (await ler(ana))[1]["jornada"] == com(**{campo: gravado})


@pytest.mark.parametrize(
    "corpo",
    [
        *(
            com(**{campo: valor})
            for campo in ("nome", "startup", "papel", "cidade")
            for valor in ("", " \u2003", 5, None)
        ),
        *(com(**{campo: "a" * 121}) for campo in ("nome", "startup")),
        *(com(**{campo: "a" * 81}) for campo in ("papel", "cidade")),
        *(com(telefone=t) for t in ("(88) 9000-000", "(88) 90000-00000", "+5588900000000", "88.90000-0000", "()-")),
        # 31 caracteres, com 10 dígitos.
        com(telefone="88" + " " * 21 + "30000000"),
        *(com(telefone=t) for t in ("٨٨٩٠٠٠٠٠٠٠٠", 88900000000, None)),
        *(com(maiorDeIdade=m) for m in (False, 1, 1.0, "true", None)),
        *(sem(campo) for campo in PERFIL),
        com(cpf="000.000.000-00"),
        {**JORNADA, "cpf": "000.000.000-00"},
        *({**JORNADA, "trilha": t} for t in ("outra", "", 1)),
        {"perfil": PERFIL},
        {"trilha": "ideacao"},
        {**JORNADA, "perfil": None},
        [],
        None,
        b"",
        b"{Marina Lopes",
        b"\xff",
    ],
)
async def test_corpo_invalido_responde_400_sem_citar_nada_e_nao_grava(
    corpo: Any, ana: Cliente, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    assert await gravar(ana, corpo) == INVALIDO
    assert await tabela(con, "entities.jornadas") == []
    assert [valor for valor in SIGILOSOS if valor in caplog.text] == []


# O banco é inalcançável: responder 401 ou 403, e não 503, prova que nada foi consultado.
async def test_sem_bearer_responde_401_e_de_outra_origem_403_antes_de_consultar(subir: Subir) -> None:
    http = await subir(DATABASE_URL=FORA_DO_AR)
    entre = (401, {"erro": "Entre para continuar."})
    assert [await ler(Cliente(http)), await gravar(Cliente(http), JORNADA)] == [entre, entre]
    de_fora = Cliente(http, origem="https://sub.exemplo.com")
    assert await gravar(de_fora, JORNADA) == (403, {"erro": "Origem não permitida."})


async def test_conta_inativa_responde_403_e_a_jornada_nao_sai(ana: Cliente, con: Con) -> None:
    await gravar(ana, JORNADA)
    await con.execute("update security.accounts set status = 'suspended'")
    inativa = (403, {"erro": "Esta conta não está ativa."})
    assert [await ler(ana), await gravar(ana, JORNADA)] == [inativa, inativa]


async def test_banco_fora_do_ar_responde_503_nas_duas_rotas(subir: Subir) -> None:
    api = Cliente(await subir(AUTH_DESATIVADA="1", DATABASE_URL=FORA_DO_AR))
    fora = (503, {"erro": "Banco de dados indisponível. Tente novamente em instantes."})
    assert [await ler(api), await gravar(api, JORNADA)] == [fora, fora]


async def test_bruno_nao_le_nem_altera_a_jornada_de_ana(ana: Cliente, entrar: Entrar) -> None:
    await gravar(ana, JORNADA)
    bruno = (await entrar("bruno@exemplo.com"))[0]
    assert await ler(bruno) == (200, VAZIA)
    do_bruno = com(nome="Bruno Dias")
    assert await gravar(bruno, do_bruno) == (200, do_bruno)
    assert (await ler(ana))[1]["jornada"] == JORNADA


async def test_o_perfil_fica_cifrado_com_a_chave_da_conta_e_fora_do_log(
    entrar: Entrar, pool: Pool, chaves: Chaves, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    ana, acesso, _ = await entrar("ana@exemplo.com")
    await gravar(ana, JORNADA)
    await ler(ana)
    (linha,) = await tabela(con, "entities.jornadas")
    conta = await abrir_conta(pool, chaves, acesso)
    assert abrir_json(linha["pii_envelope"], conta.dek, f"{conta.account_hash}|jornada") == JORNADA
    assert [valor for valor in SIGILOSOS if valor.encode() in linha["pii_envelope"] or valor in caplog.text] == []


async def test_jornada_gravada_que_nao_abre_ou_nao_confere_responde_500_sem_levar_o_conteudo_ao_log(
    entrar: Entrar, pool: Pool, chaves: Chaves, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    ana, acesso, _ = await entrar("ana@exemplo.com")
    await gravar(ana, JORNADA)
    conta = await abrir_conta(pool, chaves, acesso)
    trocar = "update entities.jornadas set pii_envelope = $1"
    await con.execute(trocar, selar_json(com(cpf="1"), conta.dek, f"{conta.account_hash}|jornada"))
    assert await ler(ana) == FALHA
    # Um envelope de outro contexto, como o de um plano, não abre.
    await con.execute(trocar, selar_json(JORNADA, conta.dek, f"{conta.account_hash}|outro"))
    assert await ler(ana) == FALHA
    assert [valor for valor in SIGILOSOS if valor in caplog.text] == []


@pytest.mark.parametrize(
    ("nome", "sugerido"),
    [(" Marina Lopes ", "Marina Lopes"), ("a" * 200, "a" * 120), (" \u2003\ufeff ", None), ("", None), (None, None)],
)
async def test_nome_sugerido_vem_da_conta_aparado_e_cortado(
    nome: str | None, sugerido: str | None, ana: Cliente, con: Con
) -> None:
    await con.execute("update users set name = $1", nome)
    assert await ler(ana) == (200, {"jornada": None, "nomeSugerido": sugerido})
