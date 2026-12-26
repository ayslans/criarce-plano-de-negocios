"""O Documento de Requisitos e o Levantamento Técnico: um por conta, gravados por seção."""

import asyncio
from collections.abc import Awaitable
from typing import Any
from uuid import UUID, uuid4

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

from criarce.banco import Pool, com_conta, conexao
from criarce.documentos import textos
from criarce.documentos.guarda import ler_versao
from criarce.documentos.textos import SECOES, TipoDeTexto, chave_natural, faltas
from criarce.equipes.repositorio import criar_equipe, desfazer_equipe
from criarce.jornada.repositorio import RepositorioJornada
from criarce.jornada.schema import Jornada
from criarce.login.papeis import tem_documentos
from criarce.login.sessoes import Acesso
from criarce.seguranca.chaves import Chaves, account_hash
from criarce.seguranca.conta import Conta, abrir_conta, abrir_conta_pessoal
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
        # `lista` tem a própria leitura, e nada se grava por aqui.
        if tipo != "lista":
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


@pytest.mark.usefixtures("equipe")
async def test_o_documento_criado_entre_a_leitura_e_a_gravacao_nao_perde_a_secao(
    ana: Pessoa, bia: Pessoa, monkeypatch: pytest.MonkeyPatch
) -> None:
    original, leituras = textos.ler_texto, 0

    async def ler_devagar(*argumentos: Any, travar: bool = False) -> Any:
        nonlocal leituras
        lido = await original(*argumentos, travar=travar)
        leituras += 1
        # Bia já leu que não há documento quando Ana cria o da equipe.
        if leituras == 1:
            await gravar(ana[0], "objetivos", "De Ana")
        return lido

    monkeypatch.setattr(textos, "ler_texto", ler_devagar)
    await gravar(bia[0], "entregas", "De Bia")
    assert (await ler(ana[0]))["secoes"] == {**VAZIAS, "objetivos": "De Ana", "entregas": "De Bia"}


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


async def test_a_base_de_antes_da_equipe_vale_na_copia(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    primeira = await gravar(ana[0], "objetivos", "A")
    lida = await gravar(ana[0], "entregas", "Boia", primeira)
    await entrar_na_equipe(pool, chaves, await formar_equipe(con, pool, chaves, bia[1].usuario_id), ana[1])
    na_equipe = await ler(ana[0])
    # Outro documento, com a mesma contagem.
    assert na_equipe["versao"] != lida and na_equipe["versao"].endswith(".2")
    r = await salvar(ana[0], "objetivos", "B", lida)
    assert (r.status_code, r.json()["versao"].split(".")[0]) == (200, na_equipe["versao"].split(".")[0])
    assert await recusa(salvar(ana[0], "objetivos", "C", lida)) == (409, "secao_alterada")


async def test_resposta_perdida_antes_de_entrar_na_equipe(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    r = await salvar(ana[0], "objetivos", "A", chave=CHAVE)
    await entrar_na_equipe(pool, chaves, await formar_equipe(con, pool, chaves, bia[1].usuario_id), ana[1])
    repetida = await salvar(ana[0], "objetivos", "A", chave=CHAVE)
    assert (repetida.status_code, repetida.json()) == (200, r.json())
    # A base devolvida, a do original, vale na cópia.
    assert (await gravar(ana[0], "objetivos", "B", repetida.json()["versao"])).endswith(".2")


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


# A entrada, a saída e o fim da equipe


ENTIDADES = "entities.entity_registry"


async def situacoes(con: Con, acesso: Acesso, chaves: Chaves) -> list[tuple[str, int]]:
    linhas = await con.fetch(
        f"select status, current_version from {ENTIDADES} where account_hash = $1 order by created_at",
        account_hash(chaves, str(acesso.usuario_id)),
    )
    return [(linha["status"], linha["current_version"]) for linha in linhas]


async def objetivos(cliente: Cliente) -> str:
    texto: str = (await ler(cliente))["secoes"]["objetivos"]
    return texto


async def test_sem_documento_na_equipe_o_da_pessoa_e_levado_e_volta_como_estava(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    antes = await gravar(bia[0], "objetivos", "Na entrada")
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id)
    assert await entrar_na_equipe(pool, chaves, equipe_id, bia[1]) == 1
    na_equipe = await ler(ana[0])
    assert na_equipe["secoes"]["objetivos"] == "Na entrada" and na_equipe["versao"] != antes
    await gravar(ana[0], "objetivos", "Na equipe", na_equipe["versao"])
    assert await con.fetchval("select count(*) from equipe_guardados") == 0

    assert await deixar_a_equipe(pool, chaves, bia[1]) == 1
    assert ((await ler(bia[0]))["versao"], await objetivos(bia[0])) == (antes, "Na entrada")
    assert await objetivos(ana[0]) == "Na equipe"


async def test_com_documento_na_equipe_o_da_pessoa_fica_guardado_e_volta(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id)
    da_equipe = await gravar(ana[0], "objetivos", "Da equipe")
    guardado = await gravar(bia[0], "objetivos", "De Bia")
    # O tipo que a equipe não tem segue o caminho comum.
    await gravar(bia[0], "contexto", "Levado", tipo="levantamento")
    for vez in range(2):
        # O mesmo documento guardado em duas participações.
        assert await entrar_na_equipe(pool, chaves, equipe_id, bia[1]) == (0 if vez else 1)
        assert ((await ler(bia[0]))["versao"], await objetivos(bia[0])) == (da_equipe, "Da equipe")
        assert (await ler(ana[0], "levantamento"))["secoes"]["contexto"] == "Levado"
        # A aba aberta com o documento guardado não grava no da equipe.
        assert await recusa(salvar(bia[0], "tarefas", "x", guardado)) == (409, "outro_documento")
        assert await deixar_a_equipe(pool, chaves, bia[1]) == 2
        assert ((await ler(bia[0]))["versao"], await objetivos(bia[0])) == (guardado, "De Bia")
    assert await con.fetchval("select count(*) from equipe_guardados") == 3
    assert await con.fetchval("select count(*) from equipe_passagens") == 1


async def test_dois_convidados_com_documento(
    ana: Pessoa, bia: Pessoa, entrar: Entrar, con: Con, pool: Pool, chaves: Chaves
) -> None:
    davi = await pessoa(entrar, "davi")
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id)
    for quem in (bia, davi):
        await gravar(quem[0], "objetivos", str(quem[1].usuario_id))
    levados = await asyncio.wait_for(
        asyncio.gather(*(entrar_na_equipe(pool, chaves, equipe_id, quem[1]) for quem in (bia, davi))), 20
    )
    assert sorted(levados) == [0, 1]
    dono, outro = (bia, davi) if levados[0] else (davi, bia)
    assert await objetivos(ana[0]) == str(dono[1].usuario_id)
    await deixar_a_equipe(pool, chaves, outro[1])
    assert await objetivos(outro[0]) == str(outro[1].usuario_id)


async def test_um_colega_cria_o_documento_durante_a_entrada(
    ana: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    equipe_id = await formar_equipe(con, pool, chaves, ana[1].usuario_id)
    await gravar(bia[0], "objetivos", "De Bia")

    def travar() -> Awaitable[Any]:
        return con.execute("lock table entities.entity_versions in share row exclusive mode")

    # Ana já inseriu o documento da equipe quando Bia tenta copiar o dela.
    r, levados = await em_fila(
        con, pool, travar, salvar(ana[0], "tarefas", "De Ana"), entrar_na_equipe(pool, chaves, equipe_id, bia[1])
    )
    assert (r.status_code, levados) == (200, 0)
    assert (await ler(bia[0]))["secoes"] == {**VAZIAS, "tarefas": "De Ana"}
    await deixar_a_equipe(pool, chaves, bia[1])
    assert await objetivos(bia[0]) == "De Bia"


async def equipe_criada(pessoa: Pessoa, pool: Pool, chaves: Chaves) -> UUID:
    return (await criar_equipe(pool, chaves, pessoa[1]))[0].id


@pytest.fixture
async def ana_com_perfil(ana: Pessoa, pool: Pool, chaves: Chaves) -> Pessoa:
    perfil = {"nome": "Ana", "startup": "Maré Clara", "papel": "Direção", "cidade": "Fortaleza", "telefone": ""}
    jornada = Jornada.model_validate({"perfil": {**perfil, "maiorDeIdade": True}, "trilha": "tracao"})
    await RepositorioJornada(pool, chaves, ana[1]).gravar(jornada)
    return ana


@pytest.mark.parametrize("caso", ["nasceu na equipe", "da representante", "de colega", "de quem saiu"])
async def test_desfazer_a_equipe(
    caso: str, ana_com_perfil: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana = ana_com_perfil
    if caso == "da representante":
        await gravar(ana[0], "objetivos", "Antes")
    if caso in ("de colega", "de quem saiu"):
        await gravar(bia[0], "objetivos", "Antes")
    equipe_id = await equipe_criada(ana, pool, chaves)
    await entrar_na_equipe(pool, chaves, equipe_id, bia[1])
    await gravar(ana[0], "objetivos", "Atual", (await ler(ana[0]))["versao"])
    if caso == "de quem saiu":
        await deixar_a_equipe(pool, chaves, bia[1])

    sem_dono = await desfazer_equipe(pool, chaves, equipe_id)

    de_colega = caso == "de colega"
    assert sem_dono == (1 if caso in ("nasceu na equipe", "de quem saiu") else 0)
    com, sem = (bia, ana) if de_colega else (ana, bia)
    assert await objetivos(com[0]) == "Atual"
    assert await objetivos(sem[0]) == ("Antes" if caso == "de quem saiu" else "")
    # O documento volta editável, com a contagem da conta em que está.
    assert (await salvar(com[0], "tarefas", "Mais", (await ler(com[0]))["versao"])).status_code == 200


async def test_desfazer_com_um_guardado_da_representante_mantem_o_anterior_no_historico(
    ana_com_perfil: Pessoa, bia: Pessoa, con: Con, pool: Pool, chaves: Chaves
) -> None:
    ana = ana_com_perfil
    guardado = await gravar(ana[0], "objetivos", "Guardado de Ana")
    await gravar(bia[0], "objetivos", "De Bia")
    # Bia cria a equipe, e a representação passa a Ana, que tem um documento guardado.
    equipe_id = await formar_equipe(con, pool, chaves, bia[1].usuario_id)
    await gravar(bia[0], "objetivos", "Da equipe")
    await entrar_na_equipe(pool, chaves, equipe_id, ana[1])
    for papel, quem in (("integrante", bia), ("representante", ana)):
        await con.execute("update equipe_pessoas set papel = $1 where usuario_id = $2", papel, quem[1].usuario_id)
    assert await desfazer_equipe(pool, chaves, equipe_id) == 1
    assert await objetivos(ana[0]) == "Da equipe"
    atual = (await ler(ana[0]))["versao"]
    assert atual.split(".")[0] == guardado.split(".")[0] and atual.endswith(".2")
    conta = await abrir_conta_pessoal(pool, chaves, ana[1])
    async with com_conta(pool, conta.account_hash) as tx:
        anterior = await ler_versao(tx, conta, UUID(atual.split(".")[0]), 1)
    assert anterior and anterior["secoes"]["objetivos"] == "Guardado de Ana"


async def test_quem_saiu_e_voltou_recebe_o_texto_atual_da_equipe(
    ana_com_perfil: Pessoa, bia: Pessoa, pool: Pool, chaves: Chaves, con: Con
) -> None:
    ana = ana_com_perfil
    await gravar(bia[0], "objetivos", "Antes")
    equipe_id = await equipe_criada(ana, pool, chaves)
    await entrar_na_equipe(pool, chaves, equipe_id, bia[1])
    await deixar_a_equipe(pool, chaves, bia[1])
    # Agora o da equipe é a cópia da primeira participação, e o dela fica guardado.
    assert await entrar_na_equipe(pool, chaves, equipe_id, bia[1]) == 0
    await gravar(ana[0], "objetivos", "Atual", (await ler(ana[0]))["versao"])
    assert await desfazer_equipe(pool, chaves, equipe_id) == 0
    assert (await objetivos(bia[0]), await objetivos(ana[0])) == ("Atual", "")
    assert await situacoes(con, bia[1], chaves) == [("active", 2)]


async def test_quem_tem_um_documento_nao_vira_mentor(ana: Pessoa, con: Con, chaves: Chaves, pool: Pool) -> None:
    async def tem() -> bool:
        async with conexao(pool) as app, app.transaction():
            return await tem_documentos(app, chaves, ana[1].usuario_id)

    assert not await tem()
    await gravar(ana[0], "contexto", "x", tipo="levantamento")
    assert await tem()
