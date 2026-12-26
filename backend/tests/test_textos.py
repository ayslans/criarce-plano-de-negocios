"""O Documento de Requisitos e o Levantamento Técnico: um por conta, gravados por seção."""

import asyncio
from collections.abc import Awaitable
from typing import Any
from uuid import uuid4

import httpx
import pytest
from conftest import (
    Cliente,
    Con,
    Entrar,
    Subir,
    deixar_a_equipe,
    em_fila,
    entrar_na_equipe,
    formar_equipe,
    mudar_durante,
    participar,
    tabela,
)
from cryptography.exceptions import InvalidTag

from criarce.banco import Pool
from criarce.documentos.textos import SECOES, TipoDeTexto, chave_natural, faltas
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import Conta, abrir_conta
from criarce.seguranca.envelope import abrir_json

URL = "/api/documentos"
CHAVE = "chave-de-teste-0001"
VAZIAS = dict.fromkeys(SECOES["requisitos"], "")
VAZIO = {"tipo": "requisitos", "versao": None, "atualizadoEm": None, "secoes": VAZIAS}

type Pessoa = tuple[Cliente, Acesso]


async def ler(cliente: Cliente, tipo: str = "requisitos") -> Any:
    r = await cliente.http.get(f"{URL}/{tipo}", headers=cliente.headers)
    assert (r.status_code, r.headers["cache-control"]) == (200, "no-store")
    return r.json()


async def salvar(
    cliente: Cliente,
    secao: str,
    texto: object,
    base: str | None = None,
    chave: str | None = "",
    tipo: str = "requisitos",
) -> httpx.Response:
    corpo = {"texto": texto, "base": base}
    return await cliente.gravar("PATCH", f"{URL}/{tipo}/secoes/{secao}", corpo, chave)


async def gravar(cliente: Cliente, secao: str, texto: str, base: str | None = None, tipo: str = "requisitos") -> str:
    r = await salvar(cliente, secao, texto, base, tipo=tipo)
    assert r.status_code == 200, r.text
    versao: str = r.json()["versao"]
    return versao


async def recusa(pedido: Awaitable[httpx.Response]) -> tuple[int, str]:
    r = await pedido
    corpo = r.json()
    assert corpo["erro"]
    return r.status_code, corpo["motivo"]


async def total(con: Con, nome: str = "entity_registry") -> int:
    quantos: int = await con.fetchval(f"select count(*) from entities.{nome}")
    return quantos


async def pessoa(entrar: Entrar, nome: str) -> Pessoa:
    cliente, acesso, _ = await entrar(f"{nome}@exemplo.com")
    return cliente, acesso


@pytest.fixture
async def ana(entrar: Entrar) -> Pessoa:
    return await pessoa(entrar, "ana")


@pytest.fixture
async def bia(entrar: Entrar) -> Pessoa:
    return await pessoa(entrar, "bia")


# Leitura e gravação


async def test_a_primeira_secao_cria_o_documento_e_as_demais_o_completam(ana: Pessoa, con: Con) -> None:
    cliente = ana[0]
    assert await ler(cliente) == VAZIO
    assert await total(con) == 0

    r = await salvar(cliente, "objetivos", "Avisar o pescador \U0001f680")
    criado = r.json()
    assert r.status_code == 200 and criado["versao"].endswith(".1") and criado["atualizadoEm"]
    assert criado["secoes"] == {**VAZIAS, "objetivos": "Avisar o pescador \U0001f680"}
    assert await ler(cliente) == criado

    # A aba aberta antes da primeira gravação ainda não tem versão: a seção estava vazia, e segue vazia.
    outro = (await salvar(cliente, "entregas", "Boia\nGuia")).json()
    assert outro["versao"] == criado["versao"].replace(".1", ".2")
    assert outro["secoes"] == {**criado["secoes"], "entregas": "Boia\nGuia"}
    assert outro["atualizadoEm"] > criado["atualizadoEm"]
    assert (await total(con), await total(con, "entity_versions")) == (1, 2)


async def test_cada_tipo_tem_o_seu_documento(ana: Pessoa, con: Con) -> None:
    await gravar(ana[0], "objetivos", "Requisito")
    await gravar(ana[0], "contexto", "Contexto", tipo="levantamento")
    assert (await ler(ana[0]))["secoes"]["objetivos"] == "Requisito"
    lido = await ler(ana[0], "levantamento")
    assert lido["secoes"] == {**dict.fromkeys(SECOES["levantamento"], ""), "contexto": "Contexto"}
    assert await total(con) == 2


async def test_repetir_a_chave_ou_o_texto_nao_cria_versao(ana: Pessoa, con: Con) -> None:
    cliente = ana[0]
    primeira = await salvar(cliente, "objetivos", "A", chave=CHAVE)
    versao = primeira.json()["versao"]
    segunda = await gravar(cliente, "objetivos", "B", versao)
    # A resposta é a da versão que a chave gravou, e não a atual.
    assert (await salvar(cliente, "objetivos", "A", chave=CHAVE)).json() == primeira.json()
    assert await gravar(cliente, "objetivos", "B", versao) == segunda
    assert (await ler(cliente))["secoes"]["objetivos"] == "B"
    assert await total(con, "entity_versions") == 2
    r = await salvar(cliente, "objetivos", "C", chave=CHAVE)
    assert r.status_code == 409


async def test_apagar_o_texto_mantem_o_documento(ana: Pessoa) -> None:
    versao = await gravar(ana[0], "objetivos", "A")
    await gravar(ana[0], "objetivos", "", versao)
    lido = await ler(ana[0])
    assert lido["versao"].endswith(".2") and lido["secoes"] == VAZIAS


async def test_pedido_fora_do_formato(ana: Pessoa, con: Con) -> None:
    cliente = ana[0]
    for tipo in ("plano", "lista", "REQUISITOS", "x"):
        assert (await cliente.http.get(f"{URL}/{tipo}", headers=cliente.headers)).status_code == 404
        assert (await salvar(cliente, "objetivos", "A", tipo=tipo)).status_code == 404
    for secao in ("contexto", "Objetivos", "x"):
        assert (await salvar(cliente, secao, "A")).status_code == 404
    assert (await salvar(cliente, "objetivos", "A", chave=None)).status_code == 400
    for base in ("x", f"{uuid4()}", f"{uuid4()}.0", f"{uuid4()}.1x"):
        assert (await salvar(cliente, "objetivos", "A", base)).status_code == 400
    for texto in (None, 1, ["a"]):
        assert (await salvar(cliente, "objetivos", texto)).status_code == 400
    assert (await cliente.gravar("PATCH", f"{URL}/requisitos/secoes/objetivos", b"{")).status_code == 400
    r = await salvar(cliente, "objetivos", "a" * 10_001)
    assert (r.status_code, r.json()) == (
        400,
        {"erro": "Use até 10.000 caracteres nesta seção.", "campo": "texto"},
    )
    assert await total(con) == 0


async def test_so_a_startup_le_e_grava(ana: Pessoa, con: Con, subir: Subir) -> None:
    cliente, acesso = ana
    assert (await cliente.http.get(f"{URL}/requisitos")).status_code == 401
    for tipo in ("mentor", "criarce"):
        await con.execute("update users set tipo = $1 where id = $2", tipo, acesso.usuario_id)
        assert (await cliente.http.get(f"{URL}/requisitos", headers=cliente.headers)).status_code == 403
        assert (await salvar(cliente, "objetivos", "A")).status_code == 403
    sem_login = Cliente(await subir(AUTH_DESATIVADA="1"))
    versao = await gravar(sem_login, "objetivos", "A")
    assert (await ler(sem_login))["versao"] == versao


async def test_a_situacao_dos_tres_documentos(ana: Pessoa) -> None:
    async def situacoes() -> dict[str, tuple[str, str | None]]:
        r = await ana[0].http.get(URL, headers=ana[0].headers)
        return {d["tipo"]: (d["situacao"], d["planoId"]) for d in r.json()["documentos"]}

    vazio = ("nao-iniciado", None)
    assert await situacoes() == {"plano": vazio, "requisitos": vazio, "levantamento": vazio}
    await gravar(ana[0], "pesquisar", "Sensores", tipo="levantamento")
    assert await situacoes() == {"plano": vazio, "requisitos": vazio, "levantamento": ("em-preenchimento", None)}


def test_falta_a_secao_vazia_ou_so_com_espacos() -> None:
    assert faltas({}, "requisitos") == list(SECOES["requisitos"])
    cheio = dict.fromkeys(SECOES["requisitos"], "x")
    assert faltas(cheio, "requisitos") == []
    assert faltas({**cheio, "entregas": " \t\u00a0\ufeff\n", "tarefas": ""}, "requisitos") == ["entregas", "tarefas"]


async def test_o_texto_fica_cifrado_e_fora_dos_registros(
    ana: Pessoa, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    await gravar(ana[0], "objetivos", "Segredo da enseada")
    for nome in (
        "entities.entity_registry",
        "entities.entity_versions",
        "ledger.transactions",
        "audit.agent_action_log",
        "idempotency.keys",
    ):
        assert "enseada" not in str(await tabela(con, nome))
    assert (await tabela(con, "ledger.transactions"))[0]["payload_delta"] == {"secao": "objetivos"}
    assert "enseada" not in caplog.text


async def test_cada_conta_e_cada_tipo_tem_a_sua_cifra(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    await gravar(ana[0], "objetivos", "De Ana")
    assert await ler(bia[0]) == VAZIO
    de_ana, de_bia = [await abrir_conta(pool, chaves, pessoa[1]) for pessoa in (ana, bia)]
    envelope = await con.fetchval("select pii_envelope from entities.entity_registry")

    def abrir(conta: Conta, tipo: TipoDeTexto) -> Any:
        return abrir_json(envelope, conta.dek, f"{de_ana.account_hash}|{chave_natural(chaves, tipo)}|1")

    assert abrir(de_ana, "requisitos")["secoes"]["objetivos"] == "De Ana"
    for conta, tipo in ((de_bia, "requisitos"), (de_ana, "levantamento")):
        with pytest.raises(InvalidTag):
            abrir(conta, tipo)


# Em equipe


@pytest.fixture
async def equipe(ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves) -> None:
    await formar_equipe(con, pool, chaves, ana[1].usuario_id, bia[1].usuario_id)


@pytest.mark.usefixtures("equipe")
async def test_mesma_secao_com_base_antiga(ana: Pessoa, bia: Pessoa) -> None:
    lida = await gravar(ana[0], "objetivos", "De Ana")
    assert (await ler(bia[0]))["secoes"]["objetivos"] == "De Ana"
    atual = await gravar(bia[0], "objetivos", "De Bia", lida)
    for base in (lida, None, lida.replace(".1", ".9")):
        assert await recusa(salvar(ana[0], "objetivos", "Outro de Ana", base)) == (409, "secao_alterada")
    assert (await ler(ana[0]))["secoes"]["objetivos"] == "De Bia"
    # Outra seção segue livre, mesmo com a base antiga; e o texto igual ao do colega não é conflito.
    assert (await gravar(ana[0], "tarefas", "Montar", lida)).endswith(".3")
    assert (await gravar(ana[0], "objetivos", "De Bia", lida)).endswith(".3")
    assert atual.endswith(".2")


@pytest.mark.usefixtures("equipe")
async def test_primeira_gravacao_simultanea(ana: Pessoa, bia: Pessoa, con: Con, pool: Pool) -> None:
    # As duas conferem que não há documento e disputam o índice: a tabela travada as mantém juntas até ali.
    def travar() -> Awaitable[Any]:
        return con.execute("lock table entities.entity_registry in share row exclusive mode")

    respostas = await em_fila(
        con, pool, travar, salvar(ana[0], "objetivos", "De Ana"), salvar(bia[0], "entregas", "De Bia")
    )
    assert [r.status_code for r in respostas] == [200, 200]
    lido = await ler(ana[0])
    assert (lido["secoes"]["objetivos"], lido["secoes"]["entregas"]) == ("De Ana", "De Bia")
    assert await total(con) == 1


@pytest.mark.usefixtures("equipe")
async def test_a_mesma_secao_ao_mesmo_tempo_na_primeira_gravacao(ana: Pessoa, bia: Pessoa, con: Con) -> None:
    respostas = await asyncio.gather(salvar(ana[0], "objetivos", "De Ana"), salvar(bia[0], "objetivos", "De Bia"))
    assert sorted(r.status_code for r in respostas) == [200, 409]
    assert await total(con, "entity_versions") == 1


async def test_a_pausa_vem_antes_da_comparacao(ana: Pessoa, con: Con) -> None:
    versao = await gravar(ana[0], "objetivos", "A")
    await con.execute(
        "insert into entities.documento_envios"
        " (account_hash, equipe_id, tipo, entity_id, versao, natural_key_hash, enviado_por)"
        " select account_hash, $1, 'requisitos', entity_id, 1, natural_key_hash, $2 from entities.entity_registry",
        uuid4(),
        ana[1].usuario_id,
    )
    for texto, base in (("B", versao), ("A", versao), ("B", None)):
        assert await recusa(salvar(ana[0], "objetivos", texto, base)) == (409, "documento_em_avaliacao")


async def test_base_de_outro_documento(ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves) -> None:
    de_bia = await gravar(bia[0], "objetivos", "De Bia")
    assert await recusa(salvar(ana[0], "objetivos", "A", de_bia)) == (409, "outro_documento")
    r = await salvar(ana[0], "objetivos", "A", de_bia)
    assert r.json()["erro"] == "Este documento mudou de lugar. O seu texto não foi gravado."
    assert (await ler(ana[0])) == VAZIO


async def test_o_texto_de_uma_equipe_deixada_nao_vai_para_a_conta_da_pessoa(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id)
    await entrar_na_equipe(pool, chaves, equipe_id, bia[1])
    lida = await gravar(bia[0], "objetivos", "Da equipe")
    await deixar_a_equipe(pool, chaves, bia[1])
    assert await recusa(salvar(bia[0], "objetivos", "Mais", lida)) == (409, "fora_da_equipe")
    assert await ler(bia[0]) == VAZIO


async def test_sair_da_equipe_durante_a_gravacao(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    await formar_equipe(con, pool, chaves, ana[1].usuario_id, bia[1].usuario_id)
    lida = await gravar(bia[0], "objetivos", "Da equipe")
    r = await mudar_durante(
        con,
        bia[1].usuario_id,
        salvar(bia[0], "objetivos", "Mais", lida),
        lambda: con.execute("update equipe_pessoas set saida_em = now() where usuario_id = $1", bia[1].usuario_id),
    )
    assert (r.status_code, r.json()["motivo"]) == (409, "fora_da_equipe")
    assert (await ler(ana[0]))["secoes"]["objetivos"] == "Da equipe"


async def test_entrar_na_equipe_durante_a_gravacao(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id)

    def entrar_agora() -> Awaitable[Any]:
        return participar(con, equipe_id, bia[1].usuario_id)

    r = await mudar_durante(con, bia[1].usuario_id, salvar(bia[0], "tarefas", "De Bia"), entrar_agora)
    assert r.status_code == 200
    assert (await ler(ana[0]))["secoes"]["tarefas"] == "De Bia"


async def test_vinte_gravacoes_de_duas_pessoas_mantem_todas_as_secoes(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    await formar_equipe(con, pool, chaves, ana[1].usuario_id, bia[1].usuario_id)

    async def percorrer(cliente: Cliente, secoes: tuple[str, ...]) -> None:
        for secao in secoes:
            versao: str | None = None
            for n in range(3):
                versao = await gravar(cliente, secao, f"{secao} {n}", versao)

    secoes = SECOES["requisitos"]
    await asyncio.gather(percorrer(ana[0], secoes[::2]), percorrer(bia[0], secoes[1::2]))
    assert (await ler(ana[0]))["secoes"] == {secao: f"{secao} 2" for secao in secoes}
    assert await total(con, "entity_versions") == 18
