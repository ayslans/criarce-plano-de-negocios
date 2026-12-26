"""A lista de compras: rascunho, versões, envio e o que cada lado lê."""

import asyncio
import json
from typing import Any
from uuid import uuid4

import httpx
import pytest
from conftest import Con, Entrar, em_fila
from test_documentos import Equipe, recusa, travar_o_vinculo
from test_documentos import equipe as equipe  # noqa: PLC0414
from test_rotas_mentor import SEM_VINCULO, Pessoa, ler, mentorar, vincular
from test_rotas_mentor import URL as STARTUPS

from criarce.banco import Pool
from criarce.lista.pedido import ResultadoDaPesquisa
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta_da_equipe
from criarce.seguranca.envelope import abrir_json, selar_json

DOCUMENTOS = "/api/documentos"
CHAVE = "chave-de-teste-0001"
OFERTA = {
    "loja": "Loja Exemplo",
    "produto": "Sensor capacitivo",
    "precoCentavos": 1890,
    "moeda": "BRL",
    "link": "https://loja.example/sensor",
}


def url(equipe: Equipe, resto: str = "") -> str:
    return f"{STARTUPS}/{equipe.id}/lista{resto}"


def item(nome: str = "Sensor", **campos: Any) -> dict[str, Any]:
    return {
        "id": uuid4().hex,
        "item": nome,
        "quantidade": 4,
        "especificacoes": "Capacitivo",
        "referencia": "v1.2",
        **campos,
    }


def na_tela(enviado: dict[str, Any]) -> dict[str, Any]:
    return {**enviado, "pesquisadoEm": None, "ofertas": []}


async def abrir(equipe: Equipe, mentor: Pessoa | None = None) -> Any:
    r = await ler((mentor or equipe.helena)[0], url(equipe))
    assert r.status_code == 200
    return r.json()


async def gravar(
    equipe: Equipe, versao: int | None, *itens: dict[str, Any], chave: str = "", mentor: Pessoa | None = None
) -> httpx.Response:
    corpo = {"versao": versao, "itens": list(itens)}
    return await (mentor or equipe.helena)[0].gravar("PUT", url(equipe), corpo, chave)


async def enviar(equipe: Equipe, versao: int, chave: str = "", mentor: Pessoa | None = None) -> httpx.Response:
    return await (mentor or equipe.helena)[0].gravar("POST", url(equipe, "/envios"), {"versao": versao}, chave)


async def historico(equipe: Equipe, antes: int | None = None) -> Any:
    r = await ler(equipe.helena[0], url(equipe, "/historico" + (f"?antes={antes}" if antes else "")))
    assert r.status_code == 200
    return r.json()


async def recebida(equipe: Equipe) -> tuple[Any, Any]:
    """A situação, como em Meus documentos, e os envios."""
    ana = equipe.ana[0]
    return (await ler(ana, DOCUMENTOS)).json()["lista"], (await ler(ana, f"{DOCUMENTOS}/lista")).json()["envios"]


async def total(con: Con) -> int:
    linhas: int = await con.fetchval("select count(*) from entities.lista_versoes")
    return linhas


# Como a pesquisa grava os preços, sem passar por ela.
async def por_preco(
    con: Con, pool: Pool, chaves: Chaves, equipe: Equipe, item_id: str, *ofertas: dict[str, Any]
) -> int:
    conta = await abrir_conta_da_equipe(pool, chaves, equipe.id, None)
    linha = await con.fetchrow("select numero, envelope from entities.lista_versoes order by numero desc limit 1")
    assert linha
    numero: int = linha["numero"]
    contexto = f"lista|{conta.account_hash}|"
    guardado: Any = abrir_json(linha["envelope"], conta.dek, f"{contexto}{numero}")
    resultado = ResultadoDaPesquisa.model_validate(
        {
            "itemId": item_id,
            "pedidoVersao": numero,
            "pesquisadoEm": "2026-12-26T14:30:00Z",
            "consultas": ["sensor"],
            "situacao": "encontrado",
            "ofertas": ofertas,
        }
    ).model_dump(mode="json")
    for guardada in guardado["itens"]:
        if guardada["id"] == item_id:
            guardada["resultado"] = resultado
    await con.execute(
        "insert into entities.lista_versoes (account_hash, numero, equipe_id, autor_id, acao, envelope)"
        " values ($1, $2, $3, $4, 'precos', $5)",
        conta.account_hash,
        numero + 1,
        equipe.id,
        equipe.helena[1].usuario_id,
        selar_json(guardado, conta.dek, f"{contexto}{numero + 1}"),
    )
    return numero + 1


async def test_o_percurso_e_o_que_cada_lado_ve(equipe: Equipe, con: Con) -> None:
    aguardando = {"situacao": "aguardando", "enviadaEm": None}
    vazia = {"startup": "Maré Clara", "versao": None, "itens": [], "enviadaEm": None}
    assert await abrir(equipe) == vazia
    assert await recebida(equipe) == (aguardando, [])

    sensor, placa = item(), item("Placa", quantidade=1, especificacoes="", referencia="")
    r = await gravar(equipe, None, sensor)
    assert (r.status_code, r.json()) == (200, {**vazia, "versao": 1, "itens": [na_tela(sensor)]})
    r = await gravar(equipe, 1, sensor, placa)
    assert (r.json()["versao"], r.json()["itens"]) == (2, [na_tela(sensor), na_tela(placa)])
    # Até o envio, a startup não sabe nem que há um rascunho.
    assert await recebida(equipe) == (aguardando, [])

    r = await enviar(equipe, 2)
    assert (r.status_code, r.json()["versao"]) == (201, 3)
    quando = r.json()["enviadaEm"]
    primeiro = {
        "enviadaEm": quando,
        "autoria": "Helena Prado",
        "itens": [{campo: valor for campo, valor in na_tela(i).items() if campo != "id"} for i in (sensor, placa)],
    }
    assert quando.endswith("Z")
    assert await recebida(equipe) == ({"situacao": "recebida", "enviadaEm": quando}, [primeiro])
    startups = (await ler(equipe.helena[0], STARTUPS)).json()["startups"]
    assert [startup["listaEnviadaEm"] for startup in startups] == [quando]

    # Enquanto o mentor trabalha, a startup continua com a última enviada.
    assert (await gravar(equipe, 3, placa)).json()["versao"] == 4
    assert (await recebida(equipe))[1] == [primeiro]
    assert (await enviar(equipe, 4)).status_code == 201
    situacao, envios = await recebida(equipe)
    assert situacao["enviadaEm"] == envios[0]["enviadaEm"] > quando
    assert ([i["item"] for i in envios[0]["itens"]], envios[1]) == (["Placa"], primeiro)
    assert await total(con) == 5


async def test_gravar_sem_mudanca_nao_cria_versao(equipe: Equipe, con: Con) -> None:
    assert (await gravar(equipe, None)).json()["versao"] is None
    sensor = item()
    for versao in (None, 1):
        assert (await gravar(equipe, versao, sensor)).json()["versao"] == 1
    # Repetir com a mesma chave responde o mesmo, mesmo depois de outra gravação.
    assert (await gravar(equipe, 1, sensor, item("Placa"), chave=CHAVE)).json()["versao"] == 2
    assert await total(con) == 2


async def test_a_mesma_chave_grava_e_envia_uma_vez(equipe: Equipe, con: Con) -> None:
    sensor = item()
    for _ in range(2):
        assert (await gravar(equipe, None, sensor, chave=CHAVE)).status_code == 200
    for _ in range(2):
        assert (await enviar(equipe, 1, CHAVE)).status_code == 201
    assert await total(con) == 2
    # A lista não está no registro de documentos: o livro guarda só o número da versão.
    transacoes = await con.fetch("select entity_id, payload_delta, after_state_hash from ledger.transactions")
    assert [(t["entity_id"], json.loads(t["payload_delta"])) for t in transacoes] == [
        (None, {"versao": "1"}),
        (None, {"versao": "2"}),
    ]
    assert len({t["after_state_hash"] for t in transacoes}) == 1


@pytest.mark.parametrize(
    "itens",
    [
        [item(quantidade=0)],
        [item(quantidade=10_000)],
        [item(quantidade="4")],
        [item(" ")],
        [item("a" * 121)],
        [item(especificacoes="a" * 501)],
        [item(referencia="a" * 301)],
        [item(id="A" * 32)],
        [item(id="a" * 32), item(id="a" * 32)],
        [item() for _ in range(51)],
        [item(ofertas=[OFERTA])],
        [item(precoCentavos=10)],
        [item(pedido=None)],
        [item(resultado=None)],
        [item(retiradas="https://loja.example")],
    ],
)
async def test_recusa_o_que_o_mentor_nao_informa_e_o_que_passa_dos_limites(
    itens: list[dict[str, Any]], equipe: Equipe, con: Con
) -> None:
    r = await gravar(equipe, None, *itens)
    assert (r.status_code, r.json()) == (400, {"erro": "Pedido inválido."})
    assert await total(con) == 0


async def test_cinquenta_itens_cabem(equipe: Equipe) -> None:
    r = await gravar(equipe, None, *(item("a" * 120, especificacoes="b" * 500) for _ in range(50)))
    assert (r.status_code, len(r.json()["itens"])) == (200, 50)


async def test_duas_janelas(equipe: Equipe, con: Con) -> None:
    sensor = item()
    await gravar(equipe, None, sensor)
    assert (await gravar(equipe, 1, {**sensor, "quantidade": 5})).status_code == 200
    pedido = gravar(equipe, 1, {**sensor, "quantidade": 6}, chave=CHAVE)
    assert await recusa(pedido) == (409, "lista_alterada")
    assert await recusa(gravar(equipe, None, item("Outro"))) == (409, "lista_alterada")
    assert await recusa(gravar(equipe, 9, item("Outro"))) == (409, "lista_alterada")
    assert (await abrir(equipe))["itens"][0]["quantidade"] == 5
    # A recusa não prende a chave: com a versão nova, o mesmo envio é avaliado de novo.
    assert (await gravar(equipe, 2, {**sensor, "quantidade": 6})).json()["versao"] == 3
    assert await total(con) == 3


async def test_preco_no_intervalo(equipe: Equipe, con: Con, pool: Pool, chaves: Chaves) -> None:
    sensor = item()
    await gravar(equipe, None, sensor)
    assert await por_preco(con, pool, chaves, equipe, sensor["id"], OFERTA) == 2
    r = await gravar(equipe, 1, {**sensor, "quantidade": 9})
    assert (r.status_code, r.json()["versao"]) == (200, 3)
    lido = r.json()["itens"][0]
    assert (lido["quantidade"], lido["ofertas"], lido["pesquisadoEm"]) == (9, [OFERTA], "2026-12-26T14:30:00.000Z")


@pytest.mark.parametrize("campo", ["item", "especificacoes", "referencia"])
async def test_mudar_o_item_retira_as_ofertas_dele(
    campo: str, equipe: Equipe, con: Con, pool: Pool, chaves: Chaves
) -> None:
    sensor, placa = item(), item("Placa")
    await gravar(equipe, None, sensor, placa)
    await por_preco(con, pool, chaves, equipe, sensor["id"], OFERTA)
    await por_preco(con, pool, chaves, equipe, placa["id"], OFERTA)
    mudado, igual = (await gravar(equipe, 3, {**sensor, campo: "Outro"}, placa)).json()["itens"]
    assert (mudado["ofertas"], mudado["pesquisadoEm"]) == ([], None)
    assert igual["ofertas"] == [OFERTA]


async def test_retirar_oferta(equipe: Equipe, con: Con, pool: Pool, chaves: Chaves) -> None:
    sensor = item()
    outra = {**OFERTA, "loja": "Outra", "precoCentavos": 2500, "link": "https://outra.example/sensor"}
    await gravar(equipe, None, sensor)
    await por_preco(con, pool, chaves, equipe, sensor["id"], OFERTA, outra)
    r = await gravar(equipe, 2, {**sensor, "retiradas": [OFERTA["link"], "https://nao-existe.example/"]})
    assert r.json()["itens"][0]["ofertas"] == [outra]
    alteracao = (await historico(equipe))["alteracoes"][0]
    assert (alteracao["acao"], [m["tipo"] for m in alteracao["mudancas"]]) == ("oferta", ["oferta"])
    # Um link que não existe mais não muda nada.
    assert (await gravar(equipe, 3, {**sensor, "retiradas": [OFERTA["link"]]})).json()["versao"] == 3
    # Sem a última, o item volta a poder ser pesquisado, e não aparece como "nada encontrado".
    r = await gravar(equipe, 3, {**sensor, "retiradas": [outra["link"]]})
    assert (r.json()["itens"][0]["ofertas"], r.json()["itens"][0]["pesquisadoEm"]) == ([], None)


async def test_o_envio_exige_itens_a_versao_atual_e_uma_mudanca(equipe: Equipe) -> None:
    assert await recusa(enviar(equipe, 1)) == (409, "lista_vazia")
    sensor = item()
    await gravar(equipe, None, sensor)
    await gravar(equipe, 1)
    assert await recusa(enviar(equipe, 2)) == (409, "lista_vazia")
    await gravar(equipe, 2, sensor)
    assert await recusa(enviar(equipe, 1)) == (409, "lista_alterada")
    assert (await enviar(equipe, 3)).status_code == 201
    r = await enviar(equipe, 4)
    assert (r.status_code, r.json()) == (409, {"erro": "Esta lista já foi enviada.", "motivo": "lista_ja_enviada"})
    # Desfazer a mudança deixa a lista como a startup já a tem.
    await gravar(equipe, 4, sensor, item("Placa"))
    await gravar(equipe, 5, sensor)
    assert await recusa(enviar(equipe, 6)) == (409, "lista_ja_enviada")


async def test_o_historico_vai_da_mais_nova_a_mais_antiga_em_paginas(equipe: Equipe) -> None:
    assert await historico(equipe) == {"alteracoes": [], "proxima": None}
    sensor = item(quantidade=1)
    await gravar(equipe, None, sensor)
    for n in range(2, 22):
        assert (await gravar(equipe, n - 1, {**sensor, "quantidade": n})).json()["versao"] == n
    pagina = await historico(equipe)
    assert ([a["versao"] for a in pagina["alteracoes"]], pagina["proxima"]) == (list(range(21, 1, -1)), 2)
    # A comparação da última da página usa a versão que ficou de fora.
    assert pagina["alteracoes"][-1]["mudancas"] == [
        {"tipo": "campo", "item": "Sensor", "campo": "quantidade", "antes": "1", "depois": "2"}
    ]
    ultima = await historico(equipe, 2)
    assert ultima["proxima"] is None
    (primeira,) = ultima["alteracoes"]
    assert primeira["data"].endswith("Z") and {**primeira, "data": None} == {
        "versao": 1,
        "acao": "itens",
        "autoria": "Helena Prado",
        "data": None,
        "mudancas": [{"tipo": "incluido", "item": "Sensor"}],
    }


@pytest.mark.parametrize("antes", ["0", "-1", "x", "9999999999"])
async def test_pagina_fora_do_formato(antes: str, equipe: Equipe) -> None:
    r = await ler(equipe.helena[0], url(equipe, f"/historico?antes={antes}"))
    assert r.status_code == 400


async def test_so_o_mentor_da_startup_alcanca_a_lista(equipe: Equipe, entrar: Entrar, con: Con) -> None:
    await gravar(equipe, None, item())
    igor = await mentorar(entrar, con, "igor@exemplo.com")
    ana = equipe.ana
    for pessoa, corpo in ((igor, SEM_VINCULO), (ana, {"erro": "Sua conta não tem acesso a esta área."})):
        respostas = [
            await ler(pessoa[0], url(equipe)),
            await ler(pessoa[0], url(equipe, "/historico")),
            await gravar(equipe, 1, mentor=pessoa),
            await enviar(equipe, 1, mentor=pessoa),
        ]
        assert [(r.status_code, r.json()) for r in respostas] == [(403, corpo)] * 4
    assert (await ler(igor[0], f"{DOCUMENTOS}/lista")).status_code == 403
    r = await ler(igor[0], f"{STARTUPS}/{uuid4()}/lista")
    assert (r.status_code, r.json()) == (403, SEM_VINCULO)
    assert await total(con) == 1


async def test_o_proximo_mentor_continua_da_ultima_versao(equipe: Equipe, entrar: Entrar, con: Con) -> None:
    sensor = item()
    await gravar(equipe, None, sensor)
    await enviar(equipe, 1)
    await gravar(equipe, 2, sensor, item("Placa"))
    await con.execute("update vinculos set encerrado_em = now()")
    assert (await gravar(equipe, 3)).json() == SEM_VINCULO
    assert [envio["autoria"] for envio in (await recebida(equipe))[1]] == ["Helena Prado"]
    igor = await mentorar(entrar, con, "igor@exemplo.com")
    await vincular(con, igor, equipe.id)
    lida = await abrir(equipe, igor)
    assert (lida["versao"], len(lida["itens"])) == (3, 2)
    assert (await enviar(equipe, 3, mentor=igor)).status_code == 201
    # Sem nome na conta, a autoria é a função.
    assert [envio["autoria"] for envio in (await recebida(equipe))[1]] == ["Mentoria", "Helena Prado"]


@pytest.mark.parametrize("gravacao_antes", [True, False])
async def test_gravacao_e_fim_do_vinculo_ao_mesmo_tempo(
    gravacao_antes: bool, equipe: Equipe, entrar: Entrar, con: Con, pool: Pool
) -> None:
    rafael, acesso, _ = await entrar("rafael@exemplo.com")
    await con.execute("update users set tipo = 'criarce' where id = $1", acesso.usuario_id)
    vinculo = await con.fetchval("select id from vinculos")
    pedidos = [
        gravar(equipe, None, item()),
        rafael.gravar("POST", f"/api/administracao/vinculos/{vinculo}/encerrar", {}),
    ]
    respostas = await em_fila(con, pool, travar_o_vinculo(con), *(pedidos if gravacao_antes else reversed(pedidos)))
    gravada, encerrado = respostas if gravacao_antes else reversed(respostas)
    assert encerrado.status_code < 300
    # A leitura depois da gravação já não tem o vínculo; o que foi gravado fica.
    assert gravada.status_code in (200, 403) and (await total(con)) == (1 if gravacao_antes else 0)


async def test_nenhuma_conexao_espera_por_outra(equipe: Equipe) -> None:
    """Com o pool cheio de gravações simultâneas, todas terminam: uma vale, e as demais são recusadas."""
    respostas = await asyncio.wait_for(asyncio.gather(*(gravar(equipe, None, item()) for _ in range(12))), 30)
    assert sorted(r.status_code for r in respostas) == [200] + [409] * 11
