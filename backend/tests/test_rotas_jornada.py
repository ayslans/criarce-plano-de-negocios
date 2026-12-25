"""Rotas `/api/jornada`: perfil e trilha de cada conta."""

import asyncio
import logging
from typing import Any

import httpx
import pytest
from conftest import (
    Cliente,
    Con,
    Entrar,
    Subir,
    formar_equipe,
    mudar_durante,
    sair_da_equipe,
    tabela,
)

from criarce.banco import Pool
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta, travar_pessoas
from criarce.seguranca.envelope import abrir_json, selar_json

FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
VAZIA = {"jornada": None, "nomeSugerido": None, "equipe": None}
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
    assert await ler(ana) == (200, {"jornada": JORNADA, "nomeSugerido": None, "equipe": None})
    outra = {"perfil": {**PERFIL, "cidade": "Crato", "telefone": ""}, "trilha": None}
    assert await gravar(ana, outra) == (200, outra)
    assert await ler(ana) == (200, {"jornada": outra, "nomeSugerido": None, "equipe": None})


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
    assert await ler(api) == (200, {"jornada": JORNADA, "nomeSugerido": None, "equipe": None})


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


# Na equipe

EQUIPE = {"startup": "Maré Clara", "cidade": "Fortaleza", "trilha": "tracao"}
DA_EQUIPE = {"perfil": {**PERFIL, "startup": "Maré Clara", "cidade": "Fortaleza"}, "trilha": "tracao"}
DE_BIA = {"nome": "Bia Rocha", "papel": "Vendas", "telefone": ""}
FORA = (
    409,
    {"erro": "Você não participa mais desta equipe. O texto não foi gravado.", "motivo": "fora_da_equipe"},
)

type Pessoa = tuple[Cliente, Acesso]


@pytest.fixture
async def dupla(entrar: Entrar) -> list[Pessoa]:
    return [(await entrar(f"{nome}@exemplo.com"))[:2] for nome in ("ana", "bia")]


async def test_na_equipe_a_startup_a_cidade_e_a_trilha_sao_as_mesmas_e_o_nome_e_o_papel_de_cada_pessoa(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), (bia, de_bia) = dupla
    await gravar(ana, JORNADA)
    await formar_equipe(con, pool, chaves, de_ana.usuario_id, de_bia.usuario_id)
    assert await ler(ana) == (200, {"jornada": DA_EQUIPE, "nomeSugerido": None, "equipe": EQUIPE})
    # Quem chega sem perfil vê os dados da equipe para começar por eles.
    assert await ler(bia) == (200, {"jornada": None, "nomeSugerido": None, "equipe": EQUIPE})

    nova = {"startup": "Maré Nova", "cidade": "Crato"}
    da_bia = {"perfil": {**PERFIL, **DE_BIA, **nova}, "trilha": "ideacao"}
    assert await gravar(bia, da_bia) == (200, da_bia)
    equipe = {**nova, "trilha": "ideacao"}
    da_ana = {"perfil": {**PERFIL, **nova}, "trilha": "ideacao"}
    assert await ler(bia) == (200, {"jornada": da_bia, "nomeSugerido": None, "equipe": equipe})
    assert await ler(ana) == (200, {"jornada": da_ana, "nomeSugerido": None, "equipe": equipe})


async def test_primeiro_perfil_na_equipe_mantem_a_trilha(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), (bia, de_bia) = dupla
    await gravar(ana, JORNADA)
    await formar_equipe(con, pool, chaves, de_ana.usuario_id, de_bia.usuario_id)
    perfil = {**PERFIL, **DE_BIA, "startup": "Maré Clara", "cidade": "Fortaleza"}
    assert await gravar(bia, {"perfil": perfil, "trilha": None}) == (200, {"perfil": perfil, "trilha": "tracao"})
    assert (await ler(ana))[1]["equipe"] == (await ler(bia))[1]["equipe"] == EQUIPE


async def test_quem_sai_volta_a_startup_a_cidade_e_a_trilha_proprias_com_o_nome_atualizado(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), (bia, de_bia) = dupla
    await gravar(ana, JORNADA)
    await formar_equipe(con, pool, chaves, de_ana.usuario_id, de_bia.usuario_id)
    renomeada = {"perfil": {**PERFIL, "nome": "Marina L.", "startup": "Maré Nova"}, "trilha": "tracao"}
    await gravar(ana, renomeada)
    await gravar(bia, renomeada)
    for acesso in (de_ana, de_bia):
        await sair_da_equipe(con, acesso.usuario_id)
    propria = {**JORNADA, "perfil": {**PERFIL, "nome": "Marina L."}}
    assert await ler(ana) == (200, {"jornada": propria, "nomeSugerido": None, "equipe": None})
    # Sem jornada anterior, fica o que ela confirmou na equipe.
    assert await ler(bia) == (200, {"jornada": renomeada, "nomeSugerido": None, "equipe": None})


async def test_na_equipe_ficam_so_a_cidade_e_a_trilha_e_do_perfil_so_o_nome_e_a_funcao_todos_cifrados(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    (ana, acesso), _ = dupla
    await formar_equipe(con, pool, chaves, acesso.usuario_id)
    await gravar(ana, JORNADA)
    await ler(ana)
    conta = await abrir_conta(pool, chaves, acesso)
    jornadas = {j["account_hash"]: j["pii_envelope"] for j in await tabela(con, "entities.jornadas")}
    da_equipe = abrir_json(jornadas[conta.account_hash], conta.dek, f"{conta.account_hash}|jornada")
    assert da_equipe == {"cidade": "Sobral", "trilha": "ideacao"}
    participacao = await con.fetchval("select perfil_envelope from equipe_pessoas")
    perfil = abrir_json(participacao, conta.dek, f"{conta.account_hash}|pessoa|{acesso.usuario_id}")
    assert perfil == {"nome": "Marina Lopes", "papel": "Fundadora"}
    gravados = [*jornadas.values(), participacao, await con.fetchval("select nome_envelope from equipes")]
    assert [v for v in SIGILOSOS if v in caplog.text or any(v.encode() in g for g in gravados)] == []


async def estado(con: Con) -> list[Any]:
    return [await con.fetch(f"select * from {t}") for t in ("entities.jornadas", "equipes", "equipe_pessoas")]


async def test_integrante_que_entra_durante_a_gravacao_grava_so_o_perfil(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), (bia, de_bia) = dupla
    entrar_na_equipe = lambda: formar_equipe(con, pool, chaves, de_bia.usuario_id, de_ana.usuario_id)
    assert await mudar_durante(con, de_ana.usuario_id, gravar(ana, JORNADA), entrar_na_equipe) == (200, DA_EQUIPE)
    assert await ler(ana) == (200, {"jornada": DA_EQUIPE, "nomeSugerido": None, "equipe": EQUIPE})
    assert (await ler(bia))[1]["equipe"] == EQUIPE
    conta = await abrir_conta(pool, chaves, de_ana)
    participacao = await con.fetchval(
        "select perfil_envelope from equipe_pessoas where usuario_id = $1", de_ana.usuario_id
    )
    perfil = abrir_json(participacao, conta.dek, f"{conta.account_hash}|pessoa|{de_ana.usuario_id}")
    assert perfil == {"nome": "Marina Lopes", "papel": "Fundadora"}
    # Já na equipe, a edição seguinte vale para todos.
    outra = com(startup="Maré Nova")
    assert await gravar(ana, outra) == (200, outra)
    assert (await ler(bia))[1]["equipe"]["startup"] == "Maré Nova"
    # A startup que ela informou antes de entrar continua a ser a dela.
    await sair_da_equipe(con, de_ana.usuario_id)
    assert (await ler(ana))[1]["jornada"] == JORNADA


async def test_integrante_com_jornada_propria_que_entra_durante_a_gravacao_guarda_nela_tudo_o_que_enviou(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), (bia, de_bia) = dupla
    await gravar(ana, com(startup="Antiga", cidade="Crato"))
    entrar_na_equipe = lambda: formar_equipe(con, pool, chaves, de_bia.usuario_id, de_ana.usuario_id)
    assert await mudar_durante(con, de_ana.usuario_id, gravar(ana, JORNADA), entrar_na_equipe) == (200, DA_EQUIPE)
    assert (await ler(bia))[1]["equipe"] == EQUIPE
    await sair_da_equipe(con, de_ana.usuario_id)
    assert (await ler(ana))[1]["jornada"] == JORNADA


async def test_a_jornada_da_equipe_so_e_regravada_quando_a_cidade_ou_a_trilha_mudam(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), _ = dupla
    await formar_equipe(con, pool, chaves, de_ana.usuario_id)
    conta = await abrir_conta(pool, chaves, de_ana)

    async def linha() -> Any:
        return await con.fetchrow("select * from entities.jornadas where account_hash = $1", conta.account_hash)

    antes = await linha()
    mesma = {"startup": "Maré Nova", "cidade": "Fortaleza"}
    assert (await gravar(ana, {"perfil": {**PERFIL, **mesma}, "trilha": "tracao"}))[0] == 200
    assert await linha() == antes
    assert (await ler(ana))[1]["equipe"] == {**EQUIPE, "startup": "Maré Nova"}
    assert (await gravar(ana, {"perfil": {**PERFIL, **mesma}, "trilha": "ideacao"}))[0] == 200
    assert await linha() != antes


async def test_quem_nao_tem_equipe_nao_consulta_equipes(ana: Cliente, con: Con) -> None:
    await gravar(ana, JORNADA)
    await con.execute("revoke select on equipes from criarce_app")
    assert (await ler(ana))[1]["jornada"] == JORNADA


async def test_representante_que_cria_a_equipe_durante_a_gravacao_grava_tudo(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), (bia, de_bia) = dupla
    enviada = {**JORNADA, "trilha": None}
    entrar_na_equipe = lambda: formar_equipe(con, pool, chaves, de_ana.usuario_id, de_bia.usuario_id)
    gravada = await mudar_durante(con, de_ana.usuario_id, gravar(ana, enviada), entrar_na_equipe)
    assert gravada == (200, {**JORNADA, "trilha": "tracao"})
    assert (await ler(bia))[1]["equipe"] == {"startup": "Horta Viva", "cidade": "Sobral", "trilha": "tracao"}


async def test_saida_durante_a_gravacao_recusa_e_nao_muda_a_jornada_de_ninguem(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), _ = dupla
    await gravar(ana, JORNADA)
    await formar_equipe(con, pool, chaves, de_ana.usuario_id)
    antes = await estado(con)
    sair = lambda: sair_da_equipe(con, de_ana.usuario_id)
    outra = com(nome="Texto da equipe", startup="Outra")
    assert await mudar_durante(con, de_ana.usuario_id, gravar(ana, outra), sair) == FORA
    depois = await estado(con)
    assert depois[:2] == antes[:2]
    assert depois[2][0]["perfil_envelope"] is None


async def test_a_gravacao_na_equipe_trava_a_equipe_antes_da_pessoa(
    dupla: list[Pessoa], pool: Pool, chaves: Chaves, con: Con
) -> None:
    (ana, de_ana), _ = dupla
    await formar_equipe(con, pool, chaves, de_ana.usuario_id)
    # Como a saída e o aceite: a linha da equipe, depois as pessoas. Na ordem inversa, as duas se travariam.
    async with asyncio.timeout(10):
        async with con.transaction():
            await con.execute("select from equipes for update")
            gravacao = asyncio.create_task(gravar(ana, JORNADA))
            while not await pool.fetchval(
                "select count(*) from pg_stat_activity"
                " where datname = current_database() and usename = 'criarce_app' and wait_event_type = 'Lock'"
            ):
                await asyncio.sleep(0.02)
            await travar_pessoas(con, [de_ana.usuario_id])
        assert (await gravacao)[0] == 200


@pytest.mark.parametrize(
    ("nome", "sugerido"),
    [(" Marina Lopes ", "Marina Lopes"), ("a" * 200, "a" * 120), (" \u2003\ufeff ", None), ("", None), (None, None)],
)
async def test_nome_sugerido_vem_da_conta_aparado_e_cortado(
    nome: str | None, sugerido: str | None, ana: Cliente, con: Con
) -> None:
    await con.execute("update users set name = $1", nome)
    assert await ler(ana) == (200, {"jornada": None, "nomeSugerido": sugerido, "equipe": None})
