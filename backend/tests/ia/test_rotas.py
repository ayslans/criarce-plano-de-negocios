import asyncio
import json
import logging
from typing import Any

import httpx
import pytest
from conftest import Cliente, Con, Entrar, Subir, formar_equipe
from openai import OpenAIError

from criarce.banco import Pool
from criarce.ia import rotas
from criarce.ia.sugestoes import CampoSugerido, Fonte, PedidoSugestao, RespostaInvalida, RespostaSugestao
from criarce.seguranca.chaves import Chaves

RESUMO = "RESUMO-SIGILOSO de sensores"
RASCUNHO = {"promocao.brindes": ["Suporte"]}
SEM_CONSENTIMENTO = (403, {"erro": "Autorize o uso da IA para continuar."})
INVALIDO = (400, {"erro": "Pedido inválido."})
INDISPONIVEL = (404, {"erro": "Assistente indisponível."})
FALHOU = (502, {"erro": "Não foi possível gerar sugestões agora. Seu texto não foi alterado."})


class _FakeServico:
    def __init__(self) -> None:
        self.pedidos: list[PedidoSugestao] = []
        self.erro: Exception | None = None
        self.demora = 0.0

    async def sugerir(self, pedido: PedidoSugestao) -> RespostaSugestao:
        self.pedidos.append(pedido)
        await asyncio.sleep(self.demora)
        if self.erro:
            raise self.erro
        return RespostaSugestao(
            campos=[CampoSugerido(id="promocao.brindes", valores=["Suporte de fixação"])],
            fontes=[Fonte(arquivo="guia.pdf", pagina=3)],
        )


def usar(c: Cliente, servico: _FakeServico | None) -> None:
    c.http._transport.app.state.sugestoes = servico  # type: ignore[attr-defined]


@pytest.fixture
def servico() -> _FakeServico:
    return _FakeServico()


@pytest.fixture
async def ana(entrar: Entrar, servico: _FakeServico) -> Cliente:
    cliente = (await entrar("ana@exemplo.com"))[0]
    usar(cliente, servico)
    return cliente


async def assistente(c: Cliente, metodo: str = "GET", corpo: Any = None) -> tuple[int, Any]:
    r = await c.http.request(metodo, "/api/assistente", json=corpo, headers=c.headers)
    return r.status_code, r.json()


async def consentir(c: Cliente) -> None:
    assert await assistente(c, "POST", {"versao": 2}) == (200, {"disponivel": True, "consentido": True})


async def com_resumo(c: Cliente, resumo: str = RESUMO) -> str:
    plano = (await c.criar({"nome": "A"})).json()
    r = await c.salvar(plano["id"], "sumario", {**plano["sumario"], "resumoNegocio": resumo})
    assert r.status_code == 200
    return str(plano["id"])


async def sugerir(c: Cliente, plano_id: str, bloco: str = "promocao", rascunho: Any = None) -> httpx.Response:
    corpo = {"bloco": bloco, "rascunho": RASCUNHO if rascunho is None else rascunho}
    return await c.http.post(f"/api/plans/{plano_id}/sugestoes", json=corpo, headers=c.headers)


def lido(r: httpx.Response) -> tuple[int, Any]:
    assert r.headers["cache-control"] == "no-store"
    return r.status_code, r.json()


async def reservados(con: Con) -> int:
    return int(await con.fetchval("select count(*) from sugestoes_ia"))


async def test_sem_bearer_ou_so_com_o_cookie_as_rotas_devolvem_401(entrar: Entrar, servico: _FakeServico) -> None:
    cliente, _, sessao = await entrar("ana@exemplo.com")
    usar(cliente, servico)
    origem = {"origin": cliente.headers["origin"]}
    for headers in (origem, {**origem, "cookie": f"criarce_sessao={sessao}"}):
        sem = Cliente(cliente.http)
        sem.headers = headers
        for metodo in ("GET", "POST", "DELETE"):
            assert (await assistente(sem, metodo, {"versao": 2}))[0] == 401
        assert (await sugerir(sem, "p1")).status_code == 401
    assert servico.pedidos == []


async def test_consentir_libera_e_retirar_volta_a_recusar(ana: Cliente, servico: _FakeServico, con: Con) -> None:
    plano_id = await com_resumo(ana)
    assert await assistente(ana) == (200, {"disponivel": True, "consentido": False})
    assert lido(await sugerir(ana, plano_id)) == SEM_CONSENTIMENTO
    assert servico.pedidos == []

    await consentir(ana)
    antes = (await ana.abrir(plano_id)).json()
    assert lido(await sugerir(ana, plano_id)) == (
        200,
        {
            "campos": [{"id": "promocao.brindes", "valores": ["Suporte de fixação"]}],
            "fontes": [{"arquivo": "guia.pdf", "pagina": 3}],
        },
    )
    (enviado,) = servico.pedidos
    assert enviado.resumo == RESUMO
    assert {c.id: c.atual for c in enviado.campos}["promocao.brindes"] == ["Suporte"]
    assert (await ana.abrir(plano_id)).json() == antes
    assert await con.fetchval("select array_agg(bloco) from sugestoes_ia") == ["promocao"]

    assert await assistente(ana, "DELETE") == (200, {"disponivel": True, "consentido": False})
    assert lido(await sugerir(ana, plano_id)) == SEM_CONSENTIMENTO
    await consentir(ana)
    assert (await sugerir(ana, plano_id)).status_code == 200


async def test_na_equipe_a_sugestao_le_o_plano_da_equipe(
    entrar: Entrar, servico: _FakeServico, pool: Pool, chaves: Chaves, con: Con
) -> None:
    ana, acesso, _ = await entrar("ana@exemplo.com")
    bia, acesso_bia, _ = await entrar("bia@exemplo.com")
    usar(ana, servico)
    await consentir(ana)
    await formar_equipe(con, pool, chaves, acesso.usuario_id, acesso_bia.usuario_id)
    plano_id = await com_resumo(bia, "Resumo da equipe")
    assert (await sugerir(ana, plano_id)).status_code == 200
    assert servico.pedidos[0].resumo == "Resumo da equipe"


async def test_consentimento_e_de_cada_pessoa_e_de_versao_anterior_nao_vale(
    ana: Cliente, entrar: Entrar, con: Con
) -> None:
    await consentir(ana)
    bia = (await entrar("bia@exemplo.com"))[0]
    assert (await assistente(bia))[1]["consentido"] is False
    await con.execute("update consentimentos_ia set versao = 1")
    assert (await assistente(ana))[1]["consentido"] is False
    await consentir(ana)


@pytest.mark.parametrize("corpo", [{"versao": 1}, {"versao": "2"}, {"versao": True}, {}, None, []])
async def test_consentimento_de_outra_versao_devolve_400(corpo: Any, ana: Cliente) -> None:
    assert await assistente(ana, "POST", corpo) == INVALIDO
    assert (await assistente(ana))[1]["consentido"] is False


@pytest.mark.parametrize(
    ("bloco", "rascunho"),
    [
        ("forcaVendas", {"forcaVendas.remuneracao": ["SIGILO"]}),
        ("desconhecido", {}),
        ("promocao", {"promocao.brindes": "texto"}),
        ("promocao", {"promocao.brindes": ["a"] * 31}),
        ("promocao", {"promocao.brindes": ["a" * 20_001]}),
        ("promocao", {f"c{n}": ["a"] for n in range(21)}),
    ],
)
async def test_corpo_invalido_ou_campo_proibido_devolve_400_sem_chamada(
    bloco: str, rascunho: Any, ana: Cliente, servico: _FakeServico, con: Con
) -> None:
    plano_id = await com_resumo(ana)
    await consentir(ana)
    assert lido(await sugerir(ana, plano_id, bloco, rascunho)) == INVALIDO
    assert servico.pedidos == [] and await reservados(con) == 0


async def test_json_quebrado_devolve_400_e_surrogate_solto_e_aceito(ana: Cliente) -> None:
    plano_id = await com_resumo(ana)
    await consentir(ana)
    url = f"/api/plans/{plano_id}/sugestoes"
    assert lido(await ana.http.post(url, content=b"{nao", headers=ana.headers)) == INVALIDO
    corpo = json.dumps({"bloco": "promocao", "rascunho": {"promocao.brindes": ["a\ud800"]}})
    assert (await ana.http.post(url, content=corpo, headers=ana.headers)).status_code == 200


async def test_plano_de_outra_conta_ou_inexistente_devolve_404_sem_gastar_limite(
    ana: Cliente, entrar: Entrar, servico: _FakeServico, con: Con
) -> None:
    await consentir(ana)
    da_bia = await com_resumo((await entrar("bia@exemplo.com"))[0])
    for plano_id in (da_bia, "inexistente", "a.b"):
        assert lido(await sugerir(ana, plano_id)) == (404, {"erro": "Plano não encontrado"})
    assert servico.pedidos == [] and await reservados(con) == 0


async def test_sem_resumo_devolve_422_e_o_da_tela_basta_no_sumario(
    ana: Cliente, servico: _FakeServico, con: Con
) -> None:
    await consentir(ana)
    plano_id = await com_resumo(ana, " ")
    esperado = {"erro": "Escreva primeiro o Resumo do negócio, na etapa Sumário."}
    assert lido(await sugerir(ana, plano_id)) == (422, esperado)
    assert servico.pedidos == [] and await reservados(con) == 0
    assert (await sugerir(ana, plano_id, "sumario", {"resumoNegocio": ["Sensores"]})).status_code == 200


async def test_vinte_e_cinco_pedidos_simultaneos_param_em_vinte_e_so_para_aquela_conta(
    ana: Cliente, entrar: Entrar, servico: _FakeServico, con: Con
) -> None:
    bia = (await entrar("bia@exemplo.com"))[0]
    planos = {c: await com_resumo(c) for c in (ana, bia)}
    for c in planos:
        await consentir(c)
    respostas = await asyncio.gather(*(sugerir(ana, planos[ana]) for _ in range(25)))
    assert sorted(r.status_code for r in respostas) == [200] * 20 + [429] * 5
    for r in respostas:
        if r.status_code == 429:
            assert 0 < int(r.headers["retry-after"]) <= 3600
            assert "limite de sugestões desta hora" in r.json()["erro"]
    assert len(servico.pedidos) == await reservados(con) == 20
    assert (await sugerir(bia, planos[bia])).status_code == 200

    # Quando o mais antigo sai da janela, abre uma vaga.
    await con.execute(
        "update sugestoes_ia set criado_em = criado_em - interval '1 hour' where id = (select min(id) from sugestoes_ia)"
    )
    assert [(await sugerir(ana, planos[ana])).status_code for _ in range(2)] == [200, 429]


@pytest.mark.parametrize("erro", [RespostaInvalida(RESUMO), OpenAIError(RESUMO)])
async def test_falha_da_ia_devolve_502_sem_mudar_o_plano_nem_citar_o_conteudo_no_log(
    erro: Exception, ana: Cliente, servico: _FakeServico, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    plano_id = await com_resumo(ana)
    await consentir(ana)
    antes = (await ana.abrir(plano_id)).json()
    servico.erro = erro
    assert lido(await sugerir(ana, plano_id)) == FALHOU
    assert (await ana.abrir(plano_id)).json() == antes
    assert type(erro).__name__ in caplog.text and "RESUMO-SIGILOSO" not in caplog.text


async def test_demora_da_ia_devolve_502(ana: Cliente, servico: _FakeServico, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(rotas, "_TEMPO_TOTAL_S", 0.05)
    plano_id = await com_resumo(ana)
    await consentir(ana)
    servico.demora = 30
    assert lido(await sugerir(ana, plano_id)) == FALHOU


async def test_a_espera_pela_ia_nao_prende_conexoes_do_banco(ana: Cliente, servico: _FakeServico) -> None:
    plano_id = await com_resumo(ana)
    await consentir(ana)
    servico.demora = 2
    # Mais pedidos do que as cinco conexões do pool.
    pendentes = [asyncio.create_task(sugerir(ana, plano_id)) for _ in range(8)]
    async with asyncio.timeout(10):
        while len(servico.pedidos) < 8:
            await asyncio.sleep(0.01)
    assert (await ana.listar()).status_code == 200
    assert not any(p.done() for p in pendentes)
    assert [r.status_code for r in await asyncio.gather(*pendentes)] == [200] * 8


# O app inteiro continua funcionando; só as sugestões ficam de fora.
@pytest.mark.parametrize("com_login", [True, False])
async def test_sem_configuracao_ou_sem_login_o_assistente_fica_indisponivel(
    com_login: bool, subir: Subir, entrar: Entrar
) -> None:
    sem_login = Cliente(await subir(OPENAI_API_KEY="sk-ficticia", AUTH_DESATIVADA="1"))
    c = (await entrar("ana@exemplo.com"))[0] if com_login else sem_login
    assert await assistente(c) == (200, {"disponivel": False, "consentido": False})
    assert await assistente(c, "DELETE") == (200, {"disponivel": False, "consentido": False})
    assert await assistente(c, "POST", {"versao": 2}) == INDISPONIVEL
    assert lido(await sugerir(c, await com_resumo(c))) == INDISPONIVEL


async def test_retirar_o_consentimento_funciona_mesmo_sem_a_ia_configurada(ana: Cliente) -> None:
    await consentir(ana)
    usar(ana, None)
    assert await assistente(ana) == (200, {"disponivel": False, "consentido": True})
    assert await assistente(ana, "DELETE") == (200, {"disponivel": False, "consentido": False})
    assert lido(await sugerir(ana, "p1")) == INDISPONIVEL


async def test_com_a_base_configurada_o_app_sobe_mesmo_com_ela_fora_do_ar(subir: Subir) -> None:
    http = await subir(OPENAI_API_KEY="sk-ficticia", IA_DATABASE_URL="postgres://x:y@127.0.0.1:1/x")
    assert (await http.get("/api/health")).status_code == 200


# Os dois documentos


async def do_documento(
    c: Cliente, tipo: str = "requisitos", secao: str = "objetivos", texto: Any = "Avisar"
) -> httpx.Response:
    corpo = {"secao": secao, "texto": texto}
    return await c.http.post(f"/api/documentos/{tipo}/sugestoes", json=corpo, headers=c.headers)


async def gravar(c: Cliente, secao: str, texto: str) -> None:
    headers = {**c.headers, "idempotency-key": secao * 3}
    corpo = {"texto": texto, "base": None}
    r = await c.http.patch(f"/api/documentos/requisitos/secoes/{secao}", json=corpo, headers=headers)
    assert r.status_code == 200


async def test_no_documento_vao_so_a_secao_o_resumo_e_o_setor(ana: Cliente, servico: _FakeServico, con: Con) -> None:
    await com_resumo(ana)
    await gravar(ana, "entregas", "ENTREGA-SIGILOSA")
    assert lido(await do_documento(ana)) == SEM_CONSENTIMENTO
    await consentir(ana)
    assert (await do_documento(ana, texto="Avisar ana@exemplo.com")).status_code == 200
    (enviado,) = servico.pedidos
    assert enviado.resumo == RESUMO
    assert [(c.id, c.atual) for c in enviado.campos] == [("objetivos", ["Avisar [e-mail]"])]
    assert "ENTREGA-SIGILOSA" not in enviado.model_dump_json()
    assert await con.fetchval("select array_agg(bloco) from sugestoes_ia") == ["requisitos.objetivos"]


async def test_antes_do_envio_vale_o_plano_alterado_por_ultimo(ana: Cliente, servico: _FakeServico) -> None:
    await consentir(ana)
    primeiro = await com_resumo(ana, "Primeiro")
    await com_resumo(ana, "Segundo")
    assert (await do_documento(ana)).status_code == 200
    sumario = (await ana.abrir(primeiro)).json()["sumario"]
    assert (await ana.salvar(primeiro, "sumario", {**sumario, "resumoNegocio": "Alterado"})).status_code == 200
    assert (await do_documento(ana)).status_code == 200
    assert [p.resumo for p in servico.pedidos] == ["Segundo", "Alterado"]


async def test_sem_plano_ou_sem_resumo_o_documento_pede_o_resumo(ana: Cliente, servico: _FakeServico, con: Con) -> None:
    await consentir(ana)
    esperado = (422, {"erro": "Escreva primeiro o Resumo do negócio, no Plano de Negócios."})
    assert lido(await do_documento(ana)) == esperado
    await com_resumo(ana, " ")
    assert lido(await do_documento(ana)) == esperado
    assert servico.pedidos == [] and await reservados(con) == 0


@pytest.mark.parametrize(
    ("tipo", "secao", "texto", "esperado"),
    [
        ("plano", "objetivos", "a", (404, {"erro": "Documento desconhecido."})),
        ("outro", "objetivos", "a", (404, {"erro": "Documento desconhecido."})),
        ("levantamento", "objetivos", "a", INVALIDO),
        ("requisitos", "objetivos", ["a"], INVALIDO),
        ("requisitos", "objetivos", "a" * 20_001, INVALIDO),
    ],
)
async def test_documento_ou_secao_desconhecida_nao_chama_a_ia(
    tipo: str, secao: str, texto: Any, esperado: tuple[int, Any], ana: Cliente, servico: _FakeServico, con: Con
) -> None:
    await com_resumo(ana)
    await consentir(ana)
    assert lido(await do_documento(ana, tipo, secao, texto)) == esperado
    assert servico.pedidos == [] and await reservados(con) == 0


async def test_o_limite_por_hora_e_comum_ao_plano_e_aos_documentos(ana: Cliente, servico: _FakeServico) -> None:
    plano_id = await com_resumo(ana)
    await consentir(ana)
    for _ in range(19):
        assert (await sugerir(ana, plano_id)).status_code == 200
    assert (await do_documento(ana)).status_code == 200
    assert (await do_documento(ana)).status_code == 429
    assert (await sugerir(ana, plano_id)).status_code == 429


async def test_a_falha_no_documento_devolve_502_sem_o_texto_no_log(
    ana: Cliente, servico: _FakeServico, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.INFO)
    await com_resumo(ana)
    await consentir(ana)
    servico.erro = OpenAIError(RESUMO)
    assert lido(await do_documento(ana, texto="TEXTO-SIGILOSO")) == FALHOU
    assert "SIGILOSO" not in caplog.text
