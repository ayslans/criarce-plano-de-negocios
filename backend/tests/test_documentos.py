"""Ciclo dos documentos: situação, pausa, envio e parecer."""

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, replace
from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from conftest import Cliente, Con, Entrar, Subir, em_fila, formar_equipe, participar, sair_da_equipe
from test_rotas_mentor import SEM_VINCULO, Pessoa, ler, listar, mentorar, vincular

from criarce.banco import Pool, assumir_mentor, conexao
from criarce.documentos import DA_STARTUP
from criarce.documentos.ciclo import Ciclo, Envio, ParecerDado, Resultado, ler_ciclo
from criarce.documentos.pareceres import hoje
from criarce.documentos.textos import SECOES
from criarce.equipes.repositorio import desfazer_equipe
from criarce.erros import Conflito, NaoEncontrado
from criarce.planos.repositorio import RepositorioPlanos
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import sujeito_da_equipe, travar_pessoas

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
        # O do envio anterior, que continua no histórico.
        (None, "aceito", ENVIO.id, OUTRO_PARECER, None),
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


async def test_depois_do_envio_o_resumo_e_o_do_plano_da_jornada(
    entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, acesso, _ = await entrar("ana@exemplo.com")
    repositorio = RepositorioPlanos(pool, chaves, acesso)
    assert await repositorio.sumario() is None
    versoes = {}
    for resumo in ("Da jornada", "Alterado depois"):
        plano = (await ana.criar({"nome": resumo})).json()
        r = await ana.salvar(plano["id"], "sumario", {**plano["sumario"], "resumoNegocio": resumo})
        versoes[resumo] = r.headers["plano-versao"]
    sumario = await repositorio.sumario()
    assert sumario and sumario.resumoNegocio == "Alterado depois"
    await enviar(con, versoes["Da jornada"])
    sumario = await repositorio.sumario()
    assert sumario and sumario.resumoNegocio == "Da jornada"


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


# O envio


URL = "/api/documentos"
ENVIAR = f"{URL}/plano/envio"
OS_TRES = pytest.mark.parametrize("tipo", DA_STARTUP)
VAZIO = {
    "tipo": "plano",
    "situacao": "nao-iniciado",
    "planoId": None,
    "enviadoEm": None,
    "prazo": None,
    "mentor": None,
    "representante": None,
    "impedimento": "sem_equipe",
}
FINANCEIRO = {
    "investimentoFixo": {"moveis": {"itens": [{"descricao": "Bancada", "valor": 900}]}},
    "faturamento": {"produtos": [{"descricao": "Boia", "quantidade": 10, "preco": 50}]},
    "custosFixos": {"agua": 80},
}


@dataclass(frozen=True)
class Equipe:
    id: UUID
    ana: Pessoa
    bia: Pessoa
    helena: Pessoa


@pytest.fixture
async def equipe(entrar: Entrar, con: Con, pool: Pool, chaves: Chaves) -> Equipe:
    ana, bia = [(await entrar(f"{nome}@exemplo.com"))[:2] for nome in ("ana", "bia")]
    helena = await mentorar(entrar, con, "helena@exemplo.com")
    await con.execute(
        "update users set name = initcap(split_part(email, '@', 1)) || ' Prado' where email not like 'bia%'"
    )
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id, bia[1].usuario_id)
    await vincular(con, helena, equipe_id)
    return Equipe(equipe_id, ana, bia, helena)


async def gravar_texto(cliente: Cliente, tipo: str, secao: str, texto: str, base: str | None) -> httpx.Response:
    return await cliente.gravar("PATCH", f"{URL}/{tipo}/secoes/{secao}", {"texto": texto, "base": base})


type Documento = tuple[str | None, str]


async def completo(cliente: Cliente, nome: str = "A", tipo: str = "plano") -> Documento:
    """O id do plano, que os outros dois não têm, e a versão."""
    if tipo != "plano":
        versao = None
        for secao in SECOES[tipo]:
            versao = (await gravar_texto(cliente, tipo, secao, f"Texto de {secao}", versao)).json()["versao"]
        return None, versao
    plano_id, _ = await criar(cliente, nome)
    await cliente.salvar(plano_id, "sumario", {"resumoNegocio": "Boias para a pesca artesanal"})
    r = await cliente.salvar(plano_id, "financeiro", FINANCEIRO)
    assert r.status_code == 200
    return plano_id, r.headers["plano-versao"]


async def editar(cliente: Cliente, documento: Documento, texto: str = "Sol", tipo: str = "plano") -> httpx.Response:
    plano_id, versao = documento
    if tipo == "plano":
        return await capa(cliente, plano_id, versao, texto)
    return await gravar_texto(cliente, tipo, SECOES[tipo][0], texto, versao)


async def abrir(cliente: Cliente, documento: Documento, tipo: str) -> Any:
    """O conteúdo, como a startup o lê."""
    if tipo == "plano":
        return (await cliente.abrir(documento[0])).json()
    lido = (await cliente.http.get(f"{URL}/{tipo}", headers=cliente.headers)).json()
    return {campo: lido[campo] for campo in ("secoes", "atualizadoEm")}


async def pedir_envio(
    cliente: Cliente, plano_id: str | None, versao: str, chave: str | None = "", tipo: str = "plano"
) -> httpx.Response:
    corpo = {"planoId": plano_id, "versao": versao} if plano_id else {"versao": versao}
    return await cliente.gravar("POST", f"{URL}/{tipo}/envio", corpo, chave)


async def ler_documento(cliente: Cliente, tipo: str = "plano") -> Any:
    r = await cliente.http.get(URL, headers=cliente.headers)
    assert (r.status_code, r.headers["cache-control"]) == (200, "no-store")
    documentos = {documento["tipo"]: documento for documento in r.json()["documentos"]}
    assert list(documentos) == ["plano", "requisitos", "levantamento"]
    return documentos[tipo]


async def recusa(pedido: Awaitable[httpx.Response]) -> tuple[int, str]:
    r = await pedido
    corpo = r.json()
    assert corpo["erro"]
    return r.status_code, corpo["motivo"]


async def total_de_envios(con: Con) -> int:
    total: int = await con.fetchval("select count(*) from entities.documento_envios")
    return total


async def test_o_envio_completo_muda_a_situacao_para_toda_a_equipe(equipe: Equipe, con: Con) -> None:
    (ana, acesso), (bia, _) = equipe.ana, equipe.bia
    da_equipe = {**VAZIO, "mentor": "Helena Prado", "representante": "Ana Prado", "impedimento": None}
    assert await ler_documento(ana) == da_equipe
    plano_id, versao = await completo(bia)
    assert await ler_documento(ana) == {**da_equipe, "situacao": "em-preenchimento"}
    assert (await ler_documento(bia))["impedimento"] == "nao_representante"

    r = await pedir_envio(ana, plano_id, versao)
    assert r.status_code == 201
    enviado = r.json()
    assert enviado == {**da_equipe, "situacao": "em-avaliacao", "planoId": plano_id, "enviadoEm": enviado["enviadoEm"]}
    assert abs(datetime.fromisoformat(enviado["enviadoEm"]) - datetime.now(UTC)).total_seconds() < 60
    assert await ler_documento(ana) == enviado
    assert await ler_documento(bia) == {**enviado, "impedimento": "nao_representante"}
    linha = await con.fetchrow("select * from entities.documento_envios")
    assert linha
    assert (linha["equipe_id"], linha["enviado_por"]) == (equipe.id, acesso.usuario_id)
    assert f"{linha['entity_id']}.{linha['versao']}" == versao
    assert await con.fetchval(
        "select payload_delta->>'envio' from ledger.transactions order by created_at desc"
    ) == str(linha["id"])
    # A pausa vale para todos.
    assert (await capa(bia, plano_id, versao)).json() == EM_AVALIACAO


async def test_o_prazo_aparece_nos_ajustes_e_o_novo_envio_o_retira(equipe: Equipe, con: Con) -> None:
    ana = equipe.ana[0]
    plano_id, versao = await completo(ana)
    assert (await pedir_envio(ana, plano_id, versao)).status_code == 201
    envio = await con.fetchval("select id from entities.documento_envios")
    await avaliar(con, envio, "ajustes")
    documento = await ler_documento(ana)
    assert (documento["situacao"], documento["prazo"]) == ("ajustes", "2027-01-15")
    # O prazo orienta: sem mudar nada, a startup pode enviar de novo.
    novo = await pedir_envio(ana, plano_id, versao)
    assert (novo.status_code, novo.json()["situacao"], novo.json()["prazo"]) == (201, "em-avaliacao", None)
    assert await total_de_envios(con) == 2


async def test_repetir_com_a_mesma_chave_mantem_um_envio(equipe: Equipe, con: Con) -> None:
    ana = equipe.ana[0]
    plano_id, versao = await completo(ana)
    primeiro, segundo = [await pedir_envio(ana, plano_id, versao, CHAVE) for _ in range(2)]
    assert (primeiro.status_code, segundo.status_code) == (201, 201)
    assert primeiro.json() == segundo.json()
    assert await total_de_envios(con) == 1


async def test_sem_equipe_sem_colega_ou_sem_mentor_o_envio_diz_o_motivo(
    entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, acesso, _ = await entrar("ana@exemplo.com")
    plano_id, versao = await completo(ana)

    async def conferir(motivo: str, plano_id: str, versao: str) -> None:
        assert (await ler_documento(ana))["impedimento"] == motivo
        assert await recusa(pedir_envio(ana, plano_id, versao)) == (409, motivo)

    await conferir("sem_equipe", plano_id, versao)
    equipe_id = await formar_equipe(con, pool, chaves, acesso.usuario_id)
    da_equipe = await completo(ana)
    await conferir("equipe_incompleta", *da_equipe)
    bia = uuid4()
    await participar(con, equipe_id, bia)
    await conferir("sem_mentor", *da_equipe)
    await vincular(con, await mentorar(entrar, con, "helena@exemplo.com"), equipe_id)
    assert (await ler_documento(ana))["impedimento"] is None
    await sair_da_equipe(con, bia)
    await conferir("equipe_incompleta", *da_equipe)
    assert await total_de_envios(con) == 0
    # O documento segue editável.
    assert (await capa(ana, *da_equipe)).status_code == 200


async def test_plano_incompleto_ou_mudado_por_um_colega_nao_e_enviado(equipe: Equipe, con: Con) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]
    plano_id, versao = await criar(ana)
    assert await recusa(pedir_envio(ana, plano_id, versao)) == (409, "documento_incompleto")
    plano_id, lida = await completo(ana, "B")
    r = await capa(bia, plano_id, lida)
    assert (await pedir_envio(ana, plano_id, lida)).json() == {
        "erro": "Um colega atualizou o plano. Confira o texto e envie de novo.",
        "motivo": "documento_alterado",
    }
    assert await total_de_envios(con) == 0
    # A chave de um pedido recusado continua livre.
    assert await recusa(pedir_envio(ana, plano_id, lida, CHAVE)) == (409, "documento_alterado")
    assert (await pedir_envio(ana, plano_id, r.headers["plano-versao"], CHAVE)).status_code == 201


async def test_o_plano_da_jornada_nao_muda_depois_do_primeiro_envio(equipe: Equipe, con: Con) -> None:
    ana = equipe.ana[0]
    plano, outro = await completo(ana), await completo(ana, "B")
    assert (await pedir_envio(ana, *plano)).status_code == 201
    for pedido in (plano, outro):
        assert await recusa(pedir_envio(ana, *pedido)) == (409, "documento_em_avaliacao")
    envio = await con.fetchval("select id from entities.documento_envios")
    await avaliar(con, envio, "ajustes")
    assert await recusa(pedir_envio(ana, *outro)) == (409, "outro_plano")
    await avaliar(con, envio, "aceito")
    assert await recusa(pedir_envio(ana, *plano)) == (409, "documento_aceito")
    assert (await ler_documento(ana))["planoId"] == plano[0]


async def test_so_a_representante_envia(equipe: Equipe, con: Con) -> None:
    pedido = await completo(equipe.ana[0])
    r = await pedir_envio(equipe.bia[0], *pedido)
    assert (r.status_code, r.json()) == (403, {"erro": "Só a pessoa representante pode fazer isso."})
    helena, acesso = equipe.helena
    for tipo in ("mentor", "criarce"):
        await con.execute("update users set tipo = $1 where id = $2", tipo, acesso.usuario_id)
        assert (await pedir_envio(helena, *pedido)).status_code == 403
        assert (await helena.http.get(URL, headers=helena.headers)).status_code == 403
    assert await total_de_envios(con) == 0


async def test_pedido_fora_do_formato(equipe: Equipe) -> None:
    ana = equipe.ana[0]
    plano_id, versao = await completo(ana)
    assert (await pedir_envio(ana, plano_id, versao, None)).status_code == 400
    assert (await ana.gravar("POST", ENVIAR, {"planoId": plano_id})).status_code == 400
    for tipo in ("lista", "PLANO", "x"):
        assert (await pedir_envio(ana, plano_id, versao, tipo=tipo)).status_code == 404
    for desconhecido in ("nao-existe", "a.b"):
        assert (await pedir_envio(ana, desconhecido, versao)).status_code == 404
    assert (await Cliente(ana.http).http.get(URL)).status_code == 401


@pytest.mark.parametrize("tipo", list(SECOES))
async def test_o_envio_de_um_texto_confere_o_pedido_as_secoes_e_a_versao(tipo: str, equipe: Equipe, con: Con) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]
    primeira, *outras = SECOES[tipo]
    r = await pedir_envio(ana, None, f"{uuid4()}.1", tipo=tipo)
    assert (r.status_code, r.json()) == (404, {"erro": "Documento não encontrado."})
    versao = (await gravar_texto(ana, tipo, primeira, "A", None)).json()["versao"]
    r = await pedir_envio(ana, None, versao, tipo=tipo)
    assert (r.status_code, r.json()) == (
        409,
        {"erro": "O documento ainda tem seções a preencher.", "motivo": "documento_incompleto"},
    )
    for secao in outras:
        lida, versao = versao, (await gravar_texto(bia, tipo, secao, "B", versao)).json()["versao"]
    r = await pedir_envio(ana, None, lida, tipo=tipo)
    assert (r.status_code, r.json()) == (
        409,
        {"erro": "Um colega atualizou o documento. Confira o texto e envie de novo.", "motivo": "documento_alterado"},
    )
    # O documento é um só: não há plano a escolher.
    assert (await pedir_envio(ana, "p1", versao, tipo=tipo)).status_code == 400
    assert (await pedir_envio(bia, None, versao, tipo=tipo)).status_code == 403
    assert await total_de_envios(con) == 0
    enviados = [await pedir_envio(ana, None, versao, CHAVE, tipo) for _ in range(2)]
    assert [(r.status_code, r.json()["situacao"], r.json()["planoId"]) for r in enviados] == [
        (201, "em-avaliacao", None)
    ] * 2
    assert await total_de_envios(con) == 1


async def test_tres_documentos_independentes(equipe: Equipe) -> None:
    ana = equipe.ana[0]
    versoes = {tipo: await completo(ana, tipo=tipo) for tipo in DA_STARTUP}

    async def situacoes() -> list[str]:
        return [(await ler_documento(ana, tipo))["situacao"] for tipo in DA_STARTUP]

    async def editaveis() -> list[str]:
        livres = []
        for tipo in DA_STARTUP:
            r = await editar(ana, versoes[tipo], str(uuid4()), tipo)
            if r.status_code == 200:
                livres.append(tipo)
                versoes[tipo] = (versoes[tipo][0], r.headers.get("plano-versao") or r.json()["versao"])
            else:
                assert r.json() == EM_AVALIACAO
        return livres

    async def mandar(tipo: str) -> None:
        assert (await pedir_envio(ana, *versoes[tipo], tipo=tipo)).status_code == 201

    await mandar("requisitos")
    assert await editaveis() == ["plano", "levantamento"]
    await mandar("plano")
    assert await editaveis() == ["levantamento"]
    await mandar("levantamento")
    assert (await situacoes(), await editaveis()) == (["em-avaliacao"] * 3, [])
    assert (await dar_parecer(equipe, tipo="requisitos")).status_code == 201
    assert await situacoes() == ["em-avaliacao", "ajustes", "em-avaliacao"]
    assert await editaveis() == ["requisitos"]
    assert [len(await ler_pareceres(ana, tipo)) for tipo in DA_STARTUP] == [0, 1, 0]


async def test_o_aviso_por_email_so_e_prometido_com_o_envio_configurado(equipe: Equipe, subir: Subir) -> None:
    for env, esperado in (({}, False), ({"RESEND_FROM": "CriarCE <aviso@exemplo.com>"}, True)):
        http = await subir(**env)
        assert (await http.get(URL, headers=equipe.ana[0].headers)).json()["avisoPorEmail"] == esperado
    sem_login = await subir(AUTH_DESATIVADA="1")
    assert (await sem_login.get(URL)).json() == {
        "documentos": [{**VAZIO, "tipo": tipo} for tipo in ("plano", "requisitos", "levantamento")],
        "lista": {"situacao": "aguardando", "enviadaEm": None},
        "avisoPorEmail": False,
    }


# As filas do envio


def travar_o_vinculo(con: Con) -> Callable[[], Awaitable[Any]]:
    return lambda: con.execute("select from vinculos for update")


async def test_dois_planos_ao_mesmo_tempo(equipe: Equipe, con: Con, pool: Pool) -> None:
    ana = equipe.ana[0]
    um, outro = await completo(ana), await completo(ana, "B")
    respostas = await em_fila(con, pool, travar_o_vinculo(con), pedir_envio(ana, *um), pedir_envio(ana, *outro))
    assert [r.status_code for r in respostas] == [201, 409]
    assert respostas[1].json()["motivo"] == "documento_em_avaliacao"
    assert await total_de_envios(con) == 1
    assert (await ler_documento(ana))["planoId"] == um[0]


async def test_vinte_gravacoes_e_um_envio(equipe: Equipe, con: Con) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]
    plano_id, _ = await completo(ana)
    corpos: dict[str, Callable[[str], Any]] = {
        "capa": lambda v: {"empresa": v},
        "operacional": lambda v: {"funcoes": v},
        "mercado": lambda v: {"segmentacao": {"cultural": v}},
        "marketing": lambda v: {"promocao": {"brindes": v}},
        "fofa": lambda v: {"forcas": [v]},
    }

    # Com uma gravação já confirmada, o envio disputa com as que ainda estão a caminho.
    primeira = asyncio.Event()

    async def salvar(secao: str, corpo: Any) -> httpx.Response:
        r = await bia.salvar(plano_id, secao, corpo)
        if r.status_code == 200:
            primeira.set()
        return r

    async def enviar_o_atual() -> str:
        await primeira.wait()
        while True:
            versao = (await ana.abrir(plano_id)).headers["plano-versao"]
            r = await pedir_envio(ana, plano_id, versao)
            if r.status_code == 201:
                return versao
            assert r.json()["motivo"] == "documento_alterado"

    pedidos = [(secao, corpos[secao](f"v{n}")) for n, secao in enumerate(list(corpos) * 4)]
    enviada, *gravacoes = await asyncio.wait_for(
        asyncio.gather(enviar_o_atual(), *(salvar(secao, corpo) for secao, corpo in pedidos)), 60
    )
    gravadas = {}
    for (secao, _), r in zip(pedidos, gravacoes, strict=True):
        if r.status_code == 200:
            gravadas[int(r.headers["plano-versao"].split(".")[1])] = (secao, r.json()[secao])
        else:
            assert r.json()["motivo"] in ("documento_em_avaliacao", "secao_alterada")
    numero = int(enviada.split(".")[1])
    assert gravadas and max(gravadas) <= numero
    assert await con.fetchval("select max(version) from entities.entity_versions") == numero
    # O texto enviado, que é o atual, tem a última gravação confirmada de cada seção.
    atual = await ana.abrir(plano_id)
    assert atual.headers["plano-versao"] == enviada
    for secao, texto in {secao: texto for _, (secao, texto) in sorted(gravadas.items())}.items():
        assert atual.json()[secao] == texto


@pytest.mark.parametrize("envio_antes", [True, False])
async def test_envio_e_desfazer_ao_mesmo_tempo(
    envio_antes: bool, equipe: Equipe, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, acesso = equipe.ana
    plano_id, versao = await completo(ana)
    pedidos = [pedir_envio(ana, plano_id, versao), desfazer_equipe(pool, chaves, equipe.id)]
    respostas = await em_fila(
        con, pool, lambda: travar_pessoas(con, [acesso.usuario_id]), *(pedidos if envio_antes else reversed(pedidos))
    )
    r = respostas[0 if envio_antes else 1]
    assert r.status_code == (201 if envio_antes else 409)
    if not envio_antes:
        assert r.json()["motivo"] == "fora_da_equipe"
    # O documento volta à pessoa em preenchimento, e o envio fica guardado com a equipe encerrada.
    assert await ler_documento(ana) == {**VAZIO, "situacao": "em-preenchimento"}
    assert await total_de_envios(con) == int(envio_antes)
    assert (await capa(ana, plano_id, (await ana.abrir(plano_id)).headers["plano-versao"])).status_code == 200


@pytest.mark.parametrize("envio_antes", [True, False])
async def test_envio_e_encerrar_acesso_ao_mesmo_tempo(
    envio_antes: bool, equipe: Equipe, entrar: Entrar, con: Con, pool: Pool
) -> None:
    ana = equipe.ana[0]
    criarce, acesso, _ = await entrar("equipe@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    url = f"/api/administracao/mentores/{equipe.helena[1].usuario_id}/encerrar"
    pedidos = [pedir_envio(ana, *await completo(ana)), criarce.gravar("POST", url, b"", None)]
    respostas = await em_fila(con, pool, travar_o_vinculo(con), *(pedidos if envio_antes else reversed(pedidos)))
    codigos = [r.status_code for r in respostas]
    assert codigos == ([201, 204] if envio_antes else [204, 409])
    documento = await ler_documento(ana)
    assert (documento["mentor"], documento["impedimento"]) == (None, "sem_mentor")
    assert documento["situacao"] == ("em-avaliacao" if envio_antes else "em-preenchimento")


# O parecer


def daqui_a(dias: int) -> str:
    return (hoje() + timedelta(days=dias)).isoformat()


def do_mentor(equipe: Equipe, tipo: str = "plano") -> str:
    return f"/api/mentor/startups/{equipe.id}/documentos/{tipo}"


async def ler_do_mentor(equipe: Equipe, mentor: Pessoa | None = None, tipo: str = "plano") -> Any:
    r = await ler((mentor or equipe.helena)[0], do_mentor(equipe, tipo))
    assert r.status_code == 200
    return r.json()


async def dar_parecer(
    equipe: Equipe,
    resultado: str = "ajustes",
    mentor: Pessoa | None = None,
    chave: str | None = "",
    tipo: str = "plano",
    **campos: Any,
) -> httpx.Response:
    """Com o envio e o último parecer que a tela acabou de ler."""
    if "envioId" not in campos:
        lido = await ler_do_mentor(equipe, mentor, tipo)
        visto = lido["pareceres"][0]["id"] if lido["pareceres"] else None
        campos = {"envioId": lido["envioId"], "parecerVisto": visto} | campos
    corpo = {"resultado": resultado, "orientacao": "Reveja o preço.", "prazo": daqui_a(10)} | campos
    return await (mentor or equipe.helena)[0].gravar("POST", f"{do_mentor(equipe, tipo)}/pareceres", corpo, chave)


async def ler_pareceres(cliente: Cliente, tipo: str = "plano") -> Any:
    r = await ler(cliente, f"{URL}/{tipo}/pareceres")
    assert r.status_code == 200
    return r.json()["pareceres"]


async def total_de_pareceres(con: Con) -> int:
    total: int = await con.fetchval("select count(*) from entities.pareceres")
    return total


async def enviado(equipe: Equipe) -> tuple[str, str]:
    plano = await completo(equipe.ana[0])
    assert (await pedir_envio(equipe.ana[0], *plano)).status_code == 201
    return plano


@OS_TRES
async def test_percurso_do_parecer_com_a_mesma_situacao_nos_dois_lados(tipo: str, equipe: Equipe) -> None:
    ana, bia = equipe.ana[0], equipe.bia[0]

    async def conferir(situacao: str, prazo: str | None = None) -> Any:
        lido, documento = await ler_do_mentor(equipe, tipo=tipo), await ler_documento(ana, tipo)
        (startup,) = await listar(equipe.helena[0])
        assert [d["tipo"] for d in startup["documentos"]] == list(DA_STARTUP)
        cartao = next(d for d in startup["documentos"] if d["tipo"] == tipo)
        assert cartao == {campo: documento[campo] for campo in ("tipo", "situacao", "enviadoEm", "prazo")}
        assert (lido["startup"], lido["situacao"], lido["enviadoEm"]) == ("Maré Clara", situacao, cartao["enviadoEm"])
        assert (documento["situacao"], documento["prazo"]) == (situacao, prazo)
        assert (lido["conteudo"] is not None) == (situacao in ("em-avaliacao", "aceito"))
        assert await ler_pareceres(ana, tipo) == await ler_pareceres(bia, tipo) == lido["pareceres"]
        return lido

    assert (await conferir("nao-iniciado"))["envioId"] is None
    documento = await completo(ana, tipo=tipo)
    assert (await conferir("em-preenchimento"))["envioId"] is None

    assert (await pedir_envio(ana, *documento, tipo=tipo)).status_code == 201
    assert (await conferir("em-avaliacao"))["conteudo"] == await abrir(ana, documento, tipo)
    assert (await editar(bia, documento, "Estrela", tipo)).json() == EM_AVALIACAO

    orientacao = "Explique o <b>preço</b>.\n\nCompare com dois concorrentes."
    r = await dar_parecer(equipe, tipo=tipo, orientacao=f"  {orientacao}\n", prazo=daqui_a(5))
    assert r.status_code == 201
    lido = await conferir("ajustes", daqui_a(5))
    assert r.json() == lido
    (parecer,) = lido["pareceres"]
    assert abs(datetime.fromisoformat(parecer.pop("data")) - datetime.now(UTC)).total_seconds() < 60
    assert UUID(parecer.pop("id"))
    assert parecer == {
        "resultado": "ajustes",
        "orientacao": orientacao,
        "prazo": daqui_a(5),
        "autoria": "Helena Prado",
    }

    # A correção também pode encurtar o prazo, até hoje.
    assert (await dar_parecer(equipe, tipo=tipo, prazo=daqui_a(0))).status_code == 201
    await conferir("ajustes", daqui_a(0))

    r = await editar(bia, documento, "Estrela", tipo)
    documento = (documento[0], r.headers.get("plano-versao") or r.json()["versao"])
    assert (await pedir_envio(ana, *documento, tipo=tipo)).status_code == 201
    conteudo = (await conferir("em-avaliacao"))["conteudo"]
    assert (conteudo["capa"]["empresa"] if tipo == "plano" else conteudo["secoes"][SECOES[tipo][0]]) == "Estrela"

    assert (await dar_parecer(equipe, "aceito", tipo=tipo, orientacao="Bom trabalho.")).status_code == 201
    assert (await conferir("aceito"))["pareceres"][0]["prazo"] is None
    assert (await editar(ana, documento, "Lua", tipo)).json() == JA_ACEITO

    # Reabrir é pedir ajustes depois do aceite.
    assert (await dar_parecer(equipe, tipo=tipo, prazo=daqui_a(20))).status_code == 201
    lido = await conferir("ajustes", daqui_a(20))
    assert [p["resultado"] for p in lido["pareceres"]] == ["ajustes", "aceito", "ajustes", "ajustes"]
    assert (await editar(ana, documento, "Lua", tipo)).status_code == 200


CAMPOS = [
    ({"resultado": None}, "resultado", "Escolha o resultado."),
    ({"resultado": "talvez"}, "resultado", "Escolha o resultado."),
    ({"orientacao": " \n "}, "orientacao", "Escreva a orientação para a startup."),
    ({"orientacao": None}, "orientacao", "Escreva a orientação para a startup."),
    ({"orientacao": "a" * 5001}, "orientacao", "Use até 5.000 caracteres na orientação."),
    ({"prazo": None}, "prazo", "Informe o prazo dos ajustes."),
    ({"prazo": "amanhã"}, "prazo", "Informe o prazo dos ajustes."),
    ({"prazo": daqui_a(-1)}, "prazo", "Escolha uma data a partir de hoje."),
]


async def test_cada_campo_invalido_do_parecer_tem_a_sua_mensagem(equipe: Equipe, con: Con) -> None:
    await enviado(equipe)
    for campos, campo, mensagem in CAMPOS:
        r = await dar_parecer(equipe, **campos)
        assert (r.status_code, r.json()) == (400, {"erro": mensagem, "campo": campo}), campos
    for estranho in ({"envioId": "x"}, {"envioId": None}):
        r = await dar_parecer(equipe, **estranho)
        assert (r.status_code, r.json()) == (400, {"erro": "Pedido inválido."})
    for corpo in (b"{", b"[]", b"null"):
        r = await equipe.helena[0].gravar("POST", f"{do_mentor(equipe)}/pareceres", corpo)
        assert (r.status_code, r.json()["erro"]) == (400, "Pedido inválido.")
    assert (await dar_parecer(equipe, chave=None)).status_code == 400
    assert await total_de_pareceres(con) == 0
    assert (await dar_parecer(equipe, orientacao="a" * 5000)).status_code == 201


async def test_o_prazo_de_um_aceite_e_ignorado(equipe: Equipe) -> None:
    await enviado(equipe)
    r = await dar_parecer(equipe, "aceito", prazo="")
    assert (r.status_code, r.json()["pareceres"][0]["prazo"]) == (201, None)


async def test_o_parecer_exige_o_envio_e_o_historico_atuais(equipe: Equipe, con: Con) -> None:
    helena = equipe.helena[0]
    r = await dar_parecer(equipe, envioId=str(uuid4()))
    assert (r.status_code, r.json()) == (404, {"erro": "Este documento ainda não foi enviado."})
    plano = await enviado(equipe)
    primeiro = (await ler_do_mentor(equipe))["envioId"]
    assert (await dar_parecer(equipe)).status_code == 201
    assert await recusa(dar_parecer(equipe, "aceito")) == (409, "aguarda_novo_envio")
    assert await recusa(dar_parecer(equipe, parecerVisto=None)) == (409, "parecer_alterado")
    assert (await pedir_envio(equipe.ana[0], *plano)).status_code == 201
    assert await recusa(dar_parecer(equipe, "aceito", envioId=primeiro)) == (409, "documento_alterado")
    assert await total_de_pareceres(con) == 1
    for tipo in ("lista", "x"):
        assert (await ler(helena, do_mentor(equipe, tipo))).status_code == 404
        r = await helena.gravar("POST", f"{do_mentor(equipe, tipo)}/pareceres", {})
        assert r.status_code == 404
        assert (await ler(equipe.ana[0], f"{URL}/{tipo}/pareceres")).status_code == 404


async def test_repetir_o_parecer_com_a_mesma_chave_mantem_um(equipe: Equipe, con: Con) -> None:
    await enviado(equipe)
    envio = (await ler_do_mentor(equipe))["envioId"]
    primeiro, segundo = [await dar_parecer(equipe, chave=CHAVE, envioId=envio) for _ in range(2)]
    assert (primeiro.status_code, segundo.status_code) == (201, 201)
    assert primeiro.json() == segundo.json()
    assert await total_de_pareceres(con) == 1


async def test_sem_vinculo_o_mentor_nao_le_nem_avalia(equipe: Equipe, entrar: Entrar, con: Con) -> None:
    await enviado(equipe)
    envio = (await ler_do_mentor(equipe))["envioId"]
    igor = await mentorar(entrar, con, "igor@exemplo.com")
    contas = await con.fetchval("select count(*) from security.accounts")

    async def conferir(mentor: Pessoa, de: Equipe) -> None:
        for r in (await ler(mentor[0], do_mentor(de)), await dar_parecer(de, mentor=mentor, envioId=envio)):
            assert (r.status_code, r.json()) == (403, SEM_VINCULO)

    await conferir(igor, equipe)
    await conferir(equipe.helena, replace(equipe, id=uuid4()))
    # Nenhuma conta nasce para uma startup que não existe.
    assert await con.fetchval("select count(*) from security.accounts") == contas
    await con.execute("update vinculos set encerrado_em = now()")
    await conferir(equipe.helena, equipe)
    for cliente in (equipe.ana[0], equipe.bia[0]):
        assert (await ler(cliente, do_mentor(equipe))).status_code == 403
    assert (await ler(equipe.helena[0], f"{URL}/plano/pareceres")).status_code == 403
    assert await total_de_pareceres(con) == 0


async def test_novo_mentor_recebe_o_historico(equipe: Equipe, entrar: Entrar, con: Con) -> None:
    await enviado(equipe)
    assert (await dar_parecer(equipe, "aceito")).status_code == 201
    await con.execute("update vinculos set encerrado_em = now()")
    # O nome é o daquele dia.
    await con.execute("update users set name = 'Outro nome' where id = $1", equipe.helena[1].usuario_id)
    igor = await mentorar(entrar, con, "igor@exemplo.com")
    await vincular(con, igor, equipe.id)
    lido = await ler_do_mentor(equipe, igor)
    assert (lido["situacao"], lido["pareceres"][0]["autoria"]) == ("aceito", "Helena Prado")
    r = await dar_parecer(equipe, mentor=igor)
    # Sem nome na conta, o endereço não aparece no lugar.
    assert (r.status_code, [p["autoria"] for p in r.json()["pareceres"]]) == (201, ["Mentoria", "Helena Prado"])


async def test_a_orientacao_fica_cifrada_e_fora_dos_registros(
    equipe: Equipe, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level("DEBUG")
    await enviado(equipe)
    assert (await dar_parecer(equipe, orientacao="Segredo da enseada")).status_code == 201
    await recusa(dar_parecer(equipe, "aceito", orientacao="Segredo da enseada"))
    gravado = ""
    for tabela in ("ledger.transactions", "audit.agent_action_log", "idempotency.keys", "entities.pareceres"):
        gravado += str([dict(linha) for linha in await con.fetch(f"select * from {tabela}")])
    assert "parecer.registrar" in gravado
    assert not [s for s in ("enseada", "Helena", "exemplo.com") if s in gravado + caplog.text]


async def test_nome_ilegivel_nao_bloqueia_a_lista(
    equipe: Equipe, entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    outra = await formar_equipe(con, pool, chaves, uuid4(), startup="Barra Nova")
    await vincular(con, equipe.helena, outra)
    rafael, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    for envelope in (b"\x00", b"\x00" * 40):
        await con.execute("update equipes set nome_envelope = $1 where id = $2", envelope, equipe.id)
        da_administracao = (await ler(rafael, "/api/administracao/startups")).json()["startups"]
        for lista in (await listar(equipe.helena[0]), da_administracao):
            assert [startup["nome"] for startup in lista] == ["Barra Nova", "Nome indisponível"]
        assert (await ler_do_mentor(equipe))["startup"] == "Nome indisponível"


@OS_TRES
async def test_papel_do_mentor_so_le_a_versao_enviada(
    tipo: str, equipe: Equipe, entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana, helena = equipe.ana[0], equipe.helena[1].usuario_id
    outra = await formar_equipe(con, pool, chaves, uuid4())

    async def versoes(mentor: UUID = helena, equipe_id: UUID = equipe.id) -> list[str]:
        conta = account_hash(chaves, sujeito_da_equipe(equipe_id))
        async with conexao(pool) as app, app.transaction():
            await assumir_mentor(app, mentor, conta)
            linhas = await app.fetch("select entity_id, version from entities.entity_versions")
        return [f"{linha['entity_id']}.{linha['version']}" for linha in linhas]

    # Os outros dois, sem envio, ficam sempre fora.
    documentos = {outro: await completo(ana, tipo=outro) for outro in DA_STARTUP}
    plano_id, primeira = documentos[tipo]
    assert int(primeira.partition(".")[2]) > 1
    assert await versoes() == []
    assert (await pedir_envio(ana, plano_id, primeira, tipo=tipo)).status_code == 201
    assert await versoes() == [primeira]
    igor = await mentorar(entrar, con, "igor@exemplo.com")
    await vincular(con, igor, outra)
    # O vínculo com outra equipe não abre esta, nem a conta de uma vale para a outra.
    for mentor, equipe_id in ((igor[1].usuario_id, equipe.id), (helena, outra), (igor[1].usuario_id, outra)):
        assert await versoes(mentor, equipe_id) == []

    assert (await dar_parecer(equipe, tipo=tipo)).status_code == 201
    r = await editar(ana, documentos[tipo], tipo=tipo)
    segunda = r.headers.get("plano-versao") or r.json()["versao"]
    assert await versoes() == []
    assert (await pedir_envio(ana, plano_id, segunda, tipo=tipo)).status_code == 201
    assert await versoes() == [segunda]
    assert (await dar_parecer(equipe, "aceito", tipo=tipo)).status_code == 201
    assert await versoes() == [segunda]
    await con.execute("update vinculos set encerrado_em = now() where mentor_id = $1", helena)
    assert await versoes() == []


@pytest.mark.parametrize("parecer_antes", [True, False])
async def test_parecer_e_fim_do_vinculo_ao_mesmo_tempo(
    parecer_antes: bool, equipe: Equipe, entrar: Entrar, con: Con, pool: Pool
) -> None:
    await enviado(equipe)
    envio = (await ler_do_mentor(equipe))["envioId"]
    criarce, acesso, _ = await entrar("equipe@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    url = f"/api/administracao/mentores/{equipe.helena[1].usuario_id}/encerrar"
    pedidos = [dar_parecer(equipe, envioId=envio), criarce.gravar("POST", url, b"", None)]
    respostas = await em_fila(con, pool, travar_o_vinculo(con), *(pedidos if parecer_antes else reversed(pedidos)))
    # Com o vínculo encerrado antes, nada é gravado. Com o parecer antes, a resposta é a leitura, que pode já não valer.
    codigos = [r.status_code for r in respostas]
    assert (codigos[0] in (201, 403) and codigos[1] == 204) if parecer_antes else codigos == [204, 403]
    assert await total_de_pareceres(con) == int(parecer_antes)


@pytest.mark.parametrize("parecer_antes", [True, False])
async def test_parecer_e_desfazer_ao_mesmo_tempo(
    parecer_antes: bool, equipe: Equipe, con: Con, pool: Pool, chaves: Chaves
) -> None:
    plano_id, _ = await enviado(equipe)
    envio = (await ler_do_mentor(equipe))["envioId"]
    pedidos = [dar_parecer(equipe, envioId=envio), desfazer_equipe(pool, chaves, equipe.id)]
    respostas = await em_fila(
        con,
        pool,
        lambda: con.execute("select from equipes for update"),
        *(pedidos if parecer_antes else reversed(pedidos)),
    )
    codigo = respostas[0 if parecer_antes else 1].status_code
    assert codigo in (201, 403) if parecer_antes else codigo == 403
    assert await total_de_pareceres(con) == int(parecer_antes)
    assert await ler_documento(equipe.ana[0]) == {**VAZIO, "situacao": "em-preenchimento"}
    assert await ler_pareceres(equipe.ana[0]) == []
    atual = (await equipe.ana[0].abrir(plano_id)).headers["plano-versao"]
    assert (await capa(equipe.ana[0], plano_id, atual)).status_code == 200


async def test_dois_pareceres_ao_mesmo_tempo(equipe: Equipe, con: Con, pool: Pool) -> None:
    await enviado(equipe)
    envio = (await ler_do_mentor(equipe))["envioId"]
    respostas = await em_fila(
        con,
        pool,
        lambda: con.execute("select from entities.entity_registry for update"),
        *(dar_parecer(equipe, resultado, envioId=envio) for resultado in ("ajustes", "aceito")),
    )
    assert [r.status_code for r in respostas] == [201, 409]
    assert respostas[1].json()["motivo"] == "parecer_alterado"
    assert await total_de_pareceres(con) == 1
