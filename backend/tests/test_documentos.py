"""Ciclo dos documentos: situação, pausa, envio e parecer."""

from dataclasses import replace
from datetime import UTC, date, datetime
from typing import Any
from uuid import UUID, uuid4

import pytest
from conftest import Cliente, Con, Entrar

from criarce.documentos.ciclo import Ciclo, Envio, ParecerDado, Resultado, ler_ciclo
from criarce.erros import Conflito, NaoEncontrado

AGORA = datetime(2026, 12, 25, 12, tzinfo=UTC)
PLANO, OUTRO_PLANO = UUID(int=1), UUID(int=2)
ENVIO = Envio(UUID(int=10), PLANO, 3, AGORA)
ACEITO = ParecerDado(UUID(int=20), "aceito", None, AGORA)
AJUSTES = ParecerDado(UUID(int=21), "ajustes", date(2027, 1, 15), AGORA)
CHAVE = "chave-de-teste-0001"
EM_AVALIACAO = {
    "erro": "Este documento está em avaliação. A edição volta quando o parecer chegar.",
    "motivo": "documento_em_avaliacao",
}
JA_ACEITO = {"erro": "Este documento foi aceito e fica só para leitura.", "motivo": "documento_aceito"}


# O ciclo, sem banco


@pytest.mark.parametrize(
    ("ciclo", "tem_documento", "situacao"),
    [
        (Ciclo(), False, "nao-iniciado"),
        (Ciclo(), True, "em-preenchimento"),
        (Ciclo(ENVIO), True, "em-avaliacao"),
        (Ciclo(ENVIO, AJUSTES), True, "ajustes"),
        (Ciclo(ENVIO, ACEITO), True, "aceito"),
    ],
)
def test_situacao_e_funcao_do_ultimo_envio_e_do_ultimo_parecer(
    ciclo: Ciclo, tem_documento: bool, situacao: str
) -> None:
    assert ciclo.situacao(tem_documento) == situacao


@pytest.mark.parametrize(
    ("ciclo", "entity_id", "motivo"),
    [
        (Ciclo(), PLANO, None),
        (Ciclo(ENVIO, AJUSTES), PLANO, None),
        (Ciclo(ENVIO), PLANO, "documento_em_avaliacao"),
        (Ciclo(ENVIO), OUTRO_PLANO, "documento_em_avaliacao"),
        (Ciclo(ENVIO, ACEITO), PLANO, "documento_aceito"),
        (Ciclo(ENVIO, AJUSTES), OUTRO_PLANO, "outro_plano"),
    ],
)
def test_transicoes_do_envio(ciclo: Ciclo, entity_id: UUID, motivo: str | None) -> None:
    if not motivo:
        return ciclo.conferir_envio(entity_id)
    with pytest.raises(Conflito) as recusa:
        ciclo.conferir_envio(entity_id)
    assert recusa.value.motivo == motivo


OUTRO_ENVIO, OUTRO_PARECER = UUID(int=11), UUID(int=29)


@pytest.mark.parametrize(
    ("parecer", "resultado", "envio_lido", "parecer_visto", "motivo"),
    [
        (None, "aceito", ENVIO.id, None, None),
        (None, "ajustes", ENVIO.id, None, None),
        (AJUSTES, "ajustes", ENVIO.id, AJUSTES.id, None),
        (ACEITO, "aceito", ENVIO.id, ACEITO.id, None),
        (ACEITO, "ajustes", ENVIO.id, ACEITO.id, None),
        (AJUSTES, "aceito", ENVIO.id, AJUSTES.id, "aguarda_novo_envio"),
        (None, "aceito", OUTRO_ENVIO, None, "documento_alterado"),
        (ACEITO, "ajustes", ENVIO.id, None, "parecer_alterado"),
        (ACEITO, "ajustes", ENVIO.id, OUTRO_PARECER, "parecer_alterado"),
        # O envio lido vem antes do parecer visto, e este, antes do aceite durante os ajustes.
        (ACEITO, "aceito", OUTRO_ENVIO, None, "documento_alterado"),
        (AJUSTES, "aceito", ENVIO.id, None, "parecer_alterado"),
    ],
)
def test_transicoes_do_parecer(
    parecer: ParecerDado | None, resultado: Resultado, envio_lido: UUID, parecer_visto: UUID | None, motivo: str | None
) -> None:
    ciclo = Ciclo(ENVIO, parecer)
    if not motivo:
        return ciclo.conferir_parecer(resultado, envio_lido, parecer_visto)
    with pytest.raises(Conflito) as recusa:
        ciclo.conferir_parecer(resultado, envio_lido, parecer_visto)
    assert recusa.value.motivo == motivo


def test_sem_envio_nao_ha_o_que_avaliar() -> None:
    with pytest.raises(NaoEncontrado):
        Ciclo().conferir_parecer("aceito", ENVIO.id, None)


# A pausa, com o banco


@pytest.fixture
async def ana(entrar: Entrar) -> Cliente:
    return (await entrar("ana@exemplo.com"))[0]


# Direto no banco, na conta em que o plano está.
async def enviar(con: Con, versao: str) -> UUID:
    entity_id, _, numero = versao.partition(".")
    envio: UUID = await con.fetchval(
        "insert into entities.documento_envios"
        " (id, account_hash, equipe_id, tipo, entity_id, versao, natural_key_hash, enviado_por)"
        " select $1, account_hash, $2, 'plano', entity_id, $4, natural_key_hash, (select id from users limit 1)"
        " from entities.entity_registry where entity_id = $3 returning id",
        uuid4(),
        uuid4(),
        UUID(entity_id),
        int(numero),
    )
    return envio


async def avaliar(con: Con, envio: UUID, resultado: Resultado) -> None:
    await con.execute(
        "insert into entities.pareceres (account_hash, envio_id, resultado, prazo, mentor_id, envelope)"
        " select account_hash, id, $2, $3, enviado_por, '\\x00' from entities.documento_envios where id = $1",
        envio,
        resultado,
        date(2027, 1, 15) if resultado == "ajustes" else None,
    )


async def criar(cliente: Cliente, nome: str = "A") -> tuple[str, str]:
    r = await cliente.criar({"nome": nome})
    assert r.status_code == 201
    return r.json()["id"], r.headers["plano-versao"]


async def capa(cliente: Cliente, plano_id: str, base: str | None, empresa: str = "Sol", chave: str = "") -> Any:
    return await cliente.salvar(plano_id, "capa", {"empresa": empresa}, chave, base=base)


async def test_pausa_recusa_secao(ana: Cliente, con: Con) -> None:
    plano_id, versao = await criar(ana)
    envio = await enviar(con, versao)
    velha = versao.replace(".1", ".9")
    # A pausa vem antes da comparação com a base.
    for base in (versao, velha):
        r = await capa(ana, plano_id, base)
        assert (r.status_code, r.json()) == (409, EM_AVALIACAO)
    await avaliar(con, envio, "aceito")
    r = await capa(ana, plano_id, versao)
    assert (r.status_code, r.json()) == (409, JA_ACEITO)
    aberto = await ana.abrir(plano_id)
    assert (aberto.headers["plano-versao"], aberto.json()["capa"]["empresa"]) == (versao, "")
    # O último parecer é o que vale: reabrir libera a edição, e o novo envio a pausa de novo.
    await avaliar(con, envio, "ajustes")
    r = await capa(ana, plano_id, versao)
    assert r.status_code == 200
    await enviar(con, r.headers["plano-versao"])
    assert (await capa(ana, plano_id, r.headers["plano-versao"], "Lua")).json() == EM_AVALIACAO


async def test_outro_plano_continua_livre(ana: Cliente, con: Con) -> None:
    _, enviado = await criar(ana)
    outro_id, outro = await criar(ana, "B")
    await enviar(con, enviado)
    assert (await capa(ana, outro_id, outro)).status_code == 200


async def test_repeticao_na_pausa_devolve_o_original(ana: Cliente, con: Con) -> None:
    plano_id, versao = await criar(ana)
    gravado = await capa(ana, plano_id, versao, chave=CHAVE)
    await enviar(con, gravado.headers["plano-versao"])
    repetido = await capa(ana, plano_id, versao, chave=CHAVE)
    assert repetido.status_code == 200
    assert repetido.headers["plano-versao"] == gravado.headers["plano-versao"]


async def test_sem_base_e_recusado(ana: Cliente) -> None:
    plano_id, _ = await criar(ana)
    r = await capa(ana, plano_id, None)
    assert (r.status_code, r.json()["motivo"]) == (409, "secao_alterada")
    assert (await ana.abrir(plano_id)).json()["capa"]["empresa"] == ""


async def test_o_ciclo_lido_e_o_do_ultimo_envio_e_de_um_so_tipo(ana: Cliente, con: Con) -> None:
    _, versao = await criar(ana)
    conta = await con.fetchval("select account_hash from entities.entity_registry")
    assert await ler_ciclo(con, conta, "plano") == Ciclo()
    primeiro = await enviar(con, versao)
    await avaliar(con, primeiro, "ajustes")
    lido = await ler_ciclo(con, conta, "plano")
    assert lido.envio and lido.parecer
    assert (lido.envio.id, lido.envio.versao, lido.parecer.prazo) == (primeiro, 1, date(2027, 1, 15))
    segundo = await enviar(con, versao)
    novo = await ler_ciclo(con, conta, "plano")
    assert novo.envio and novo == replace(novo, parecer=None) and novo.envio.id == segundo
    assert await ler_ciclo(con, conta, "requisitos") == Ciclo()
