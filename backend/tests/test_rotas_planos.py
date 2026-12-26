"""`plans.test.ts`, `repositorio-padrao.test.ts` e o bloco de planos de `com-usuario.test.ts` portados."""

import asyncio
import logging
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg
import httpx
import pytest
from conftest import (
    Cliente,
    Con,
    Entrar,
    Subir,
    deixar_a_equipe,
    entrar_na_equipe,
    mudar_durante,
    participar,
    tabela,
)

from criarce.app import criar_app
from criarce.banco import Pool, com_conta, criar_pool
from criarce.config import Config, ler_config
from criarce.equipes.passagem import levar_documentos
from criarce.equipes.repositorio import desfazer_equipe
from criarce.erros import ChaveMestraError
from criarce.ia.consentimento import registrar_consentimento
from criarce.login.sessoes import Acesso, encerrar_sessao
from criarce.operacao.legados import migrar_legados
from criarce.planos.repositorio import gravar_plano
from criarce.planos.rotas import chaves_do_app
from criarce.planos.schema import plano_padrao
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta
from criarce.seguranca.envelope import selar_json

FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
CHAVE = "chave-de-teste-0001"
NAO_ENCONTRADO = (404, {"erro": "Plano não encontrado"})
FALHA = (500, {"erro": "Não foi possível concluir a operação. Tente novamente em instantes."})
INDISPONIVEL = (503, {"erro": "Banco de dados indisponível. Tente novamente em instantes."})


# Com o login desativado, como em `plans.test.ts`.
@pytest.fixture
async def api(subir: Subir) -> Cliente:
    return Cliente(await subir(AUTH_DESATIVADA="1"))


@pytest.fixture
async def ana(entrar: Entrar) -> Cliente:
    return (await entrar("ana@exemplo.com"))[0]


def resposta(r: httpx.Response) -> tuple[int, Any]:
    assert r.headers["cache-control"] == "no-store"
    return r.status_code, r.json()


def registros(caplog: pytest.LogCaptureFixture) -> list[str]:
    return [r.getMessage() for r in caplog.records if r.name == "criarce" and r.levelno >= logging.ERROR]


async def novo(cliente: Cliente, nome: str = "A") -> Any:
    r = await cliente.criar({"nome": nome})
    assert r.status_code == 201
    return r.json()


# plans.test.ts


async def test_post_cria_201_e_get_lista(api: Cliente) -> None:
    plano = await novo(api, "Padaria")
    assert plano["nome"] == "Padaria"
    r = await api.listar()
    resumo = {"id": plano["id"], "nome": "Padaria", "atualizadoEm": plano["atualizadoEm"]}
    assert (r.status_code, r.json()) == (200, [resumo])
    assert r.headers["content-type"] == "application/json"


async def test_get_devolve_404_para_inexistente_e_para_id_com_path_traversal(api: Cliente) -> None:
    for plano_id in ("inexistente", "..%252Fsegredo", "a.b"):
        assert resposta(await api.abrir(plano_id)) == NAO_ENCONTRADO
    # A barra decodificada muda o caminho: quem responde é o 404 geral, e não a rota do plano.
    assert resposta(await api.abrir("%2E%2E%2Fsegredo")) == (404, {"erro": "Não encontrado."})


@pytest.mark.parametrize("corpo", [{"empresa": 42}, b"{nao-json", b"", b"null"])
async def test_patch_com_corpo_invalido_devolve_400_com_issues_e_deixa_o_plano_como_estava(
    corpo: Any, api: Cliente
) -> None:
    plano = await novo(api)
    status, lido = resposta(await api.salvar(plano["id"], "capa", corpo))
    assert status == 400
    assert lido["issues"] and all(issue["message"] for issue in lido["issues"])
    assert resposta(await api.abrir(plano["id"])) == (200, plano)


async def test_patch_em_secao_desconhecida_ou_plano_inexistente_devolve_404(api: Cliente) -> None:
    plano = await novo(api)
    assert resposta(await api.salvar(plano["id"], "xyz", {})) == (404, {"erro": "Seção desconhecida"})
    assert resposta(await api.salvar("nao-existe", "capa", {})) == NAO_ENCONTRADO
    assert resposta(await api.salvar("a.b", "capa", {})) == NAO_ENCONTRADO


async def test_patch_valido_devolve_200_e_o_get_seguinte_reflete_a_mudanca(api: Cliente) -> None:
    plano = await novo(api)
    status, salvo = resposta(await api.salvar(plano["id"], "capa", {**plano["capa"], "empresa": "Padaria Sol"}))
    assert (status, salvo["capa"]["empresa"]) == (200, "Padaria Sol")
    assert resposta(await api.abrir(plano["id"])) == (200, salvo)


async def test_patch_aceita_a_chave_avaliacoes(api: Cliente) -> None:
    plano = await novo(api)
    status, salvo = resposta(await api.salvar(plano["id"], "avaliacoes", {"mercado": "Bom"}))
    assert (status, salvo["avaliacoes"]) == (200, {"mercado": "Bom"})


@pytest.mark.parametrize("chave", [None, "a" * 15])
async def test_post_e_patch_sem_idempotency_key_valida_devolvem_400_citando_o_cabecalho(
    chave: str | None, api: Cliente
) -> None:
    plano = await novo(api)
    respostas = [
        await api.criar({"nome": "B"}, chave),
        await api.salvar(plano["id"], "capa", {"empresa": "Nova"}, chave),
    ]
    erro = (
        "Envie o cabeçalho Idempotency-Key com 16 a 128 caracteres: "
        "letras sem acento, números, dois-pontos, hífen ou sublinhado."
    )
    assert [resposta(r) for r in respostas] == [(400, {"erro": erro})] * 2
    assert len((await api.listar()).json()) == 1
    assert (await api.abrir(plano["id"])).json() == plano


async def test_idempotency_key_repetida_e_recusada(api: Cliente) -> None:
    cabecalhos = [("idempotency-key", CHAVE), ("idempotency-key", CHAVE)]
    r = await api.http.post("/api/plans", json={"nome": "A"}, headers=cabecalhos)
    assert r.status_code == 400


async def test_banco_indisponivel_responde_503_nas_quatro_operacoes(
    subir: Subir, caplog: pytest.LogCaptureFixture
) -> None:
    api = Cliente(await subir(AUTH_DESATIVADA="1", DATABASE_URL=FORA_DO_AR))
    respostas = [
        await api.listar(),
        await api.criar({"nome": "A"}),
        await api.abrir("abc"),
        await api.salvar("abc", "capa", {"empresa": "X"}, base=None),
    ]
    assert [resposta(r) for r in respostas] == [INDISPONIVEL] * 4
    logs = registros(caplog)
    assert len(logs) == 4 and all(log.startswith("Banco de dados indisponível") for log in logs)


# O banco é inalcançável: responder 401, e não 503, prova que nada foi consultado.
async def test_sem_bearer_o_401_vem_antes_de_qualquer_resposta_sobre_o_plano_ou_o_corpo(subir: Subir) -> None:
    api = Cliente(await subir(DATABASE_URL=FORA_DO_AR))
    respostas = [
        await api.listar(),
        await api.criar({"nome": "A"}),
        await api.abrir("abc"),
        await api.salvar("abc", "capa", {"empresa": "X"}),
        await api.criar({}),
        await api.salvar("abc", "capa", b"{nao-json"),
        await api.salvar("abc", "capa", {"empresa": 42}),
        await api.salvar("abc", "xyz", {}),
        await api.salvar("a.b", "capa", {}),
        await api.criar({}, None),
    ]
    assert [resposta(r) for r in respostas] == [(401, {"erro": "Entre para continuar."})] * 10


async def test_escrita_de_outra_origem_responde_403_antes_de_qualquer_consulta(subir: Subir) -> None:
    de_fora = Cliente(await subir(DATABASE_URL=FORA_DO_AR), origem="https://sub.exemplo.com")
    assert resposta(await de_fora.criar({})) == (403, {"erro": "Origem não permitida."})


# API de planos com login, de com-usuario.test.ts


async def test_o_plano_de_outra_pessoa_responde_igual_a_um_inexistente_e_nao_muda(entrar: Entrar) -> None:
    ana, bia = (await entrar("ana@exemplo.com"))[0], (await entrar("bia@exemplo.com"))[0]
    criado = await novo(ana, "Da Ana")
    assert resposta(await bia.listar()) == (200, [])
    assert [p["id"] for p in (await ana.listar()).json()] == [criado["id"]]
    for plano_id in (criado["id"], "nao-existe"):
        assert resposta(await bia.abrir(plano_id)) == NAO_ENCONTRADO
        assert resposta(await bia.salvar(plano_id, "capa", {"empresa": "Invadida"})) == NAO_ENCONTRADO
        assert resposta(await bia.salvar(plano_id, "avaliacoes", {"mercado": "Bom"})) == NAO_ENCONTRADO
    assert resposta(await ana.abrir(criado["id"])) == (200, criado)


# A chave é de cada conta: a de outra pessoa nem repete a resposta dela nem conflita.
async def test_a_chave_de_outra_pessoa_nao_devolve_o_plano_dela(entrar: Entrar) -> None:
    ana, bia = (await entrar("ana@exemplo.com"))[0], (await entrar("bia@exemplo.com"))[0]
    da_ana, da_bia = await ana.criar({"nome": "Padaria"}, CHAVE), await bia.criar({"nome": "Padaria"}, CHAVE)
    assert da_bia.status_code == 201
    assert da_ana.json()["id"] != da_bia.json()["id"]


async def test_sair_e_entrar_de_novo_traz_o_plano_de_volta_com_hash_novo_e_sem_expor_nenhum_hash(
    entrar: Entrar, pool: Pool, con: Con
) -> None:
    ana, acesso, sessao = await entrar("ana@exemplo.com")
    criacao = await ana.criar({"nome": "Da Ana"})
    plano_id = criacao.json()["id"]
    await encerrar_sessao(pool, sessao)
    assert (await ana.listar()).status_code == 401
    assert (await ana.salvar(plano_id, "capa", {})).status_code == 401

    nova, acesso_novo, _ = await entrar("ana@exemplo.com")
    respostas = [criacao, await nova.listar(), await nova.salvar(plano_id, "capa", {"empresa": "Nova"})]
    assert [r.status_code for r in respostas] == [201, 200, 200]
    assert [p["id"] for p in respostas[1].json()] == [plano_id]
    assert [(t["operation"], t["actor_id"]) for t in await tabela(con, "ledger.transactions")] == [
        ("plano.criar", acesso.sessao_hash),
        ("plano.salvar_secao", acesso_novo.sessao_hash),
    ]
    for r in respostas:
        assert acesso.sessao_hash not in r.text and acesso_novo.sessao_hash not in r.text


@pytest.mark.parametrize("operacao", ["criar", "salvar"])
async def test_falha_de_consulta_responde_500_sem_levar_o_plano_ao_log(
    operacao: str, ana: Cliente, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    await con.execute("alter table idempotency.keys add constraint falha check (state <> 'processing')")
    texto = "Plano sigiloso"
    r = await (ana.criar({"nome": texto}) if operacao == "criar" else ana.salvar("abc", "capa", {"empresa": texto}))
    assert resposta(r) == FALHA
    assert registros(caplog) == ["Erro inesperado {'name': 'CheckViolationError', 'code': '23514'}"]
    assert "sigiloso" not in caplog.text


async def test_plano_gravado_fora_do_formato_responde_500_sem_levar_as_chaves_de_avaliacoes_ao_log(
    entrar: Entrar, pool: Pool, chaves: Chaves, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    ana, acesso, _ = await entrar("ana@exemplo.com")
    plano = await novo(ana, "Da Ana")
    conta = await abrir_conta(pool, chaves, acesso)
    (entidade,) = await tabela(con, "entities.entity_registry")
    invalido = {**plano, "avaliacoes": {"Maria, CPF 123": "Péssimo"}}
    contexto = f"{conta.account_hash}|{entidade['natural_key_hash']}|1"
    await con.execute(
        "update entities.entity_registry set pii_envelope = $1", selar_json(invalido, conta.dek, contexto)
    )
    assert resposta(await ana.abrir(plano["id"])) == FALHA
    assert registros(caplog) == ["Conteúdo gravado fora do formato {'name': 'ValidationError'}"]
    # A lista não valida o plano inteiro: ele continua aparecendo.
    assert [p["id"] for p in (await ana.listar()).json()] == [plano["id"]]


async def test_reenviar_o_post_com_a_mesma_chave_devolve_o_mesmo_plano_e_outro_conteudo_devolve_409(
    ana: Cliente,
) -> None:
    primeira = resposta(await ana.criar({"nome": "Padaria"}, CHAVE))
    assert primeira[0] == 201
    assert resposta(await ana.criar({"nome": "Padaria"}, CHAVE)) == primeira
    erro = {"erro": "Esta chave de idempotência já foi usada com outro conteúdo."}
    assert resposta(await ana.criar({"nome": "Oficina"}, CHAVE)) == (409, erro)
    assert len((await ana.listar()).json()) == 1


async def test_gravacao_em_andamento_com_a_mesma_chave_responde_409_com_retry_after(ana: Cliente, con: Con) -> None:
    await ana.criar({"nome": "Padaria"}, CHAVE)
    await con.execute("update idempotency.keys set state = 'processing', locked_until = now() + interval '1 minute'")
    r = await ana.criar({"nome": "Padaria"}, CHAVE)
    erro = {"erro": "Esta gravação ainda está em andamento. Tente novamente em instantes."}
    assert resposta(r) == (409, erro)
    assert 0 < int(r.headers["retry-after"]) <= 60


async def test_gravacao_que_aguarda_aprovacao_responde_202_sem_o_plano(ana: Cliente, con: Con) -> None:
    await ana.criar({"nome": "Padaria"}, CHAVE)
    await con.execute("update idempotency.keys set state = 'awaiting_approval'")
    r = await ana.criar({"nome": "Padaria"}, CHAVE)
    assert "retry-after" not in r.headers
    assert resposta(r) == (202, {"erro": "Esta gravação aguarda aprovação."})


async def test_chave_que_esgotou_as_tentativas_responde_409_e_o_plano_inexistente_repete_o_404(
    ana: Cliente, con: Con
) -> None:
    for _ in range(2):
        assert resposta(await ana.salvar("nao-existe", "capa", {"empresa": "X"}, CHAVE)) == NAO_ENCONTRADO
    await con.execute("update idempotency.keys set state = 'failed_retryable', attempt_count = 5")
    erro = {"erro": "Esta gravação não pode ser repetida com a mesma chave."}
    for _ in range(2):
        r = await ana.salvar("nao-existe", "capa", {"empresa": "X"}, CHAVE)
        assert resposta(r) == (409, erro)
        assert "retry-after" not in r.headers


async def test_corpo_invalido_responde_400_e_fica_na_auditoria_sem_o_conteudo(ana: Cliente, con: Con) -> None:
    respostas = [
        await ana.criar({"nome": ""}),
        await ana.salvar("abc", "capa", b"{sigiloso"),
        await ana.salvar("abc", "capa", {"empresa": ["sigiloso"]}),
    ]
    assert [resposta(r) for r in respostas] == [
        (400, {"issues": [{"path": ["nome"], "message": "Valor inválido"}]}),
        (400, {"issues": [{"message": "JSON inválido"}]}),
        (400, {"issues": [{"path": ["empresa"], "message": "Valor inválido"}]}),
    ]
    auditoria = await tabela(con, "audit.agent_action_log")
    assert [(a["action_name"], a["outcome"], a["metadata"]) for a in auditoria] == [
        ("plano.criar", "denied", {"motivo": "corpo_invalido"}),
        ("plano.salvar_secao", "denied", {"motivo": "corpo_invalido"}),
        ("plano.salvar_secao", "denied", {"motivo": "corpo_invalido"}),
    ]
    assert await tabela(con, "ledger.transactions") == []


async def test_conta_inativa_responde_403_e_nenhum_plano_sai(ana: Cliente, con: Con) -> None:
    await novo(ana, "Padaria")
    await con.execute("update security.accounts set status = 'suspended'")
    inativa = (403, {"erro": "Esta conta não está ativa."})
    assert resposta(await ana.listar()) == inativa
    assert resposta(await ana.criar({"nome": "B"})) == inativa


async def test_banco_sem_a_impressao_da_chave_responde_500_generico_com_a_causa_so_no_log(
    ana: Cliente, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    await con.execute("delete from security.chave_mestra")
    assert resposta(await ana.listar()) == FALHA
    (log,) = registros(caplog)
    assert log.startswith("Chave mestra recusada") and "criarce.operacao migrar" in log


# Além do que a suíte TypeScript cobre


@pytest.mark.parametrize(
    ("dados", "caminhos"),
    [
        ({"regimeTributario": {"tipo": "sigiloso"}}, [["regimeTributario"]]),
        (
            {"regimeTributario": {"tipo": "MEI", "atividades": [{"atividade": "sigiloso"}]}},
            [["regimeTributario", "atividades", 0, "atividade"]],
        ),
        (
            {"sazonalidade": {"anos": [{"estagio": ["sigiloso"] + [1] * 11}] + [{}] * 4}},
            [["sazonalidade", "anos", 0, "estagio", 0]],
        ),
        ({"dataInicio": "\ud800sigiloso"}, [["dataInicio"]]),
        ({"indicadores": {"tma": "sigiloso", "diasUteis": 0}}, [["indicadores", "diasUteis"], ["indicadores", "tma"]]),
    ],
)
async def test_issues_trazem_o_caminho_do_campo_e_nunca_o_valor(dados: Any, caminhos: Any, api: Cliente) -> None:
    r = await api.salvar("abc", "financeiro", dados)
    assert r.status_code == 400
    assert r.json() == {"issues": [{"path": caminho, "message": "Valor inválido"} for caminho in caminhos]}


@pytest.mark.parametrize(
    ("nome", "gravado"),
    [
        ("  \ufeffPadaria\u00a0", "Padaria"),
        # O `max(120)` do Zod conta caracteres Unicode, não unidades UTF-16.
        ("🚀" * 120, "🚀" * 120),
        ("🚀" * 121, None),
        ("👨\u200d👩\u200d👧" * 24, "👨\u200d👩\u200d👧" * 24),
        ("👨\u200d👩\u200d👧" * 25, None),
        ("\ud800" * 120, "\ud800" * 120),
        ("\ud800" * 121, None),
        ("a" * 120, "a" * 120),
        ("a" * 121, None),
        (" \u2003\ufeff ", None),
        # O `trim` do JavaScript não tira estes.
        ("\u0085", "\u0085"),
        (" \x1c ", "\x1c"),
        (5, None),
        (None, None),
    ],
)
async def test_o_nome_segue_o_trim_e_o_tamanho_do_javascript(nome: Any, gravado: str | None, api: Cliente) -> None:
    r = await api.criar({"nome": nome})
    assert (r.status_code, r.json().get("nome")) == ((201, gravado) if gravado else (400, None))


@pytest.mark.parametrize("corpo", [b"", b"{", b"null", b"[]", b"{}"])
async def test_post_com_corpo_ilegivel_devolve_400_com_issues(corpo: bytes, api: Cliente) -> None:
    r = await api.criar(corpo)
    assert r.status_code == 400 and r.json()["issues"]


async def test_surrogate_solto_volta_como_veio_em_todas_as_rotas(api: Cliente) -> None:
    solto = "a\ud800b\udc00 🚀"
    plano = await novo(api, solto)
    respostas = [
        await api.criar({"nome": solto}, CHAVE),
        await api.criar({"nome": solto}, CHAVE),
        await api.salvar(plano["id"], "avaliacoes", {solto: "Bom"}),
        await api.salvar(plano["id"], "capa", {"empresa": solto}),
        await api.abrir(plano["id"]),
        await api.listar(),
    ]
    assert [r.status_code for r in respostas] == [201, 201, 200, 200, 200, 200]
    for r in respostas:
        # O texto exato do `JSON.stringify`: só o surrogate solto sai escapado.
        assert '"a\\ud800b\\udc00 🚀"' in r.content.decode()
    aberto = respostas[4].json()
    assert (aberto["nome"], aberto["capa"]["empresa"], aberto["avaliacoes"]) == (solto, solto, {solto: "Bom"})
    assert (await api.salvar(plano["id"], "avaliacoes", {solto: solto})).status_code == 400
    assert (await api.salvar(plano["id"], "financeiro", {"regimeTributario": {"tipo": solto}})).status_code == 400


async def test_20_gravacoes_simultaneas_no_mesmo_plano_preservam_todas(ana: Cliente, con: Con) -> None:
    plano = await novo(ana)
    # Nove seções existem: cada uma recebe duas ou três das 20 gravações.
    campos = {
        "capa": "empresa",
        "sumario": "setor",
        "operacional": "funcoes",
        "parecer": "texto",
        "mercado": None,
        "marketing": None,
        "financeiro": None,
        "fofa": None,
        "avaliacoes": None,
    }

    def corpo(secao: str, n: int) -> Any:
        especiais: dict[str, Any] = {
            "mercado": {"segmentacao": {"cultural": f"v{n}"}},
            "marketing": {"promocao": {"brindes": f"v{n}"}},
            "financeiro": {"custosFixos": {"agua": n}},
            "fofa": {"forcas": [f"v{n}"]},
            "avaliacoes": {f"v{n}": "Bom"},
        }
        return especiais.get(secao) or {campos[secao]: f"v{n}"}

    pedidos = [(secao, n) for n, secao in enumerate((list(campos) * 3)[:20])]

    # Na mesma seção, cada gravação parte da anterior: sem isso, ela seria um conflito, e não uma gravação perdida.
    async def em_serie(secao: str) -> list[tuple[str, httpx.Response]]:
        gravadas, base = [], versao(await ana.abrir(plano["id"]))
        for n in [n for outra, n in pedidos if outra == secao]:
            r = await ana.salvar(plano["id"], secao, corpo(secao, n), base=base)
            gravadas.append((secao, r))
            base = versao(r)
        return gravadas

    listas = await asyncio.wait_for(asyncio.gather(*(em_serie(secao) for secao in campos)), 60)
    por_secao = [gravada for lista in listas for gravada in lista]
    respostas = [r for _, r in por_secao]
    assert [r.status_code for r in respostas] == [200] * 20

    # Cada resposta é a versão que o pedido gravou, com o que ele mandou; a última tem uma gravação de cada seção.
    por_data = sorted((r.json() for r in respostas), key=lambda p: p["atualizadoEm"])
    assert len({p["atualizadoEm"] for p in por_data}) == 20
    final = (await ana.abrir(plano["id"])).json()
    assert final == por_data[-1]
    ultima = {
        secao: r.json()
        for secao, r in sorted(por_secao, key=lambda x: x[1].json()["atualizadoEm"])
    }
    assert len(ultima) == 9
    for secao, gravado in ultima.items():
        assert final[secao] == gravado[secao] != plano[secao]

    # O histórico é uma corrente só: ninguém partiu de uma versão velha.
    historico = sorted(
        await con.fetch(
            "select v.version, t.before_state_hash, t.after_state_hash from ledger.transactions t"
            " join entities.entity_versions v on v.canonical_fingerprint = t.after_state_hash"
        ),
        key=lambda t: t["version"],
    )
    assert [t["version"] for t in historico] == list(range(1, 22))
    assert [t["before_state_hash"] for t in historico[1:]] == [t["after_state_hash"] for t in historico[:-1]]


@pytest.mark.parametrize("operacao", ["criar", "salvar"])
async def test_queda_depois_do_commit_responde_503_e_o_reenvio_devolve_o_gravado_sem_duplicar(
    operacao: str, ana: Cliente, con: Con, monkeypatch: pytest.MonkeyPatch
) -> None:
    plano = await novo(ana)
    pids: list[int] = []
    original = asyncpg.Connection.reset

    # O pool limpa a conexão ao recebê-la de volta: é a primeira ida ao servidor depois do COMMIT.
    async def derrubar(self: Any, *, timeout: float | None = None) -> None:
        if not pids and await con.fetchval("select count(*) from ledger.transactions") == 2:
            pids.append(self.get_server_pid())
            await con.execute("select pg_terminate_backend($1)", pids[0])
        await original(self, timeout=timeout)

    monkeypatch.setattr(asyncpg.Connection, "reset", derrubar)

    async def enviar() -> httpx.Response:
        if operacao == "criar":
            return await ana.criar({"nome": "Padaria"}, CHAVE)
        return await ana.salvar(plano["id"], "capa", {"empresa": "Nova"}, CHAVE)

    assert resposta(await enviar()) == INDISPONIVEL
    assert len(pids) == 1
    status, reenviado = resposta(await enviar())
    assert status == (201 if operacao == "criar" else 200)
    assert (await ana.abrir(reenviado["id"])).json() == reenviado
    assert len((await ana.listar()).json()) == (2 if operacao == "criar" else 1)
    assert len(await tabela(con, "entities.entity_versions")) == 2
    assert len(await tabela(con, "ledger.transactions")) == 2


# repositorio-padrao.test.ts: a chave mestra do processo


@pytest.fixture
def app_sem_banco(pasta_de_chaves: Path) -> Any:
    env = {"AUTH_DESATIVADA": "1", "DATABASE_URL": FORA_DO_AR, "CHAVES_DIR": str(pasta_de_chaves)}
    pasta_de_chaves.mkdir()
    return criar_app(ler_config(env))


def test_sem_o_arquivo_da_chave_mestra_lanca_antes_de_consultar(app_sem_banco: Any) -> None:
    with pytest.raises(ChaveMestraError):
        chaves_do_app(app_sem_banco)


def test_arquivo_da_chave_malformado_ou_ilegivel_lanca_com_a_causa(app_sem_banco: Any, pasta_de_chaves: Path) -> None:
    mestra = pasta_de_chaves / "mestra"
    mestra.write_text("curta")
    with pytest.raises(ChaveMestraError) as erro:
        chaves_do_app(app_sem_banco)
    assert str(erro.value.__cause__) == "Arquivo de chave inválido: mestra"
    mestra.unlink()
    mestra.mkdir()
    with pytest.raises(ChaveMestraError) as erro:
        chaves_do_app(app_sem_banco)
    assert isinstance(erro.value.__cause__, OSError)


def test_le_a_chave_mestra_uma_vez_por_processo_e_a_ausencia_nao_fica_memorizada(
    app_sem_banco: Any, pasta_de_chaves: Path
) -> None:
    with pytest.raises(ChaveMestraError):
        chaves_do_app(app_sem_banco)
    (pasta_de_chaves / "mestra").write_text("01" * 32)
    lidas = chaves_do_app(app_sem_banco)
    (pasta_de_chaves / "mestra").unlink()
    assert chaves_do_app(app_sem_banco) is lidas


@pytest.mark.parametrize("tipo", ["mentor", "criarce"])
async def test_mentor_e_criarce_recebem_403_em_planos_jornada_e_ia(tipo: str, ana: Cliente, con: Con) -> None:
    await con.execute("update users set tipo = $1", tipo)
    rotas = [
        ("GET", "/api/plans"),
        ("POST", "/api/plans"),
        ("GET", "/api/plans/abc"),
        ("PATCH", "/api/plans/abc/sections/capa"),
        ("GET", "/api/jornada"),
        ("PUT", "/api/jornada"),
        ("POST", "/api/plans/abc/sugestoes"),
        # Para o mentor, o assistente é a pesquisa de preços: `tests/lista/test_rota_precos.py`.
        *([("GET", "/api/assistente"), ("POST", "/api/assistente")] if tipo == "criarce" else []),
    ]
    for metodo, rota in rotas:
        r = await ana.gravar(metodo, rota, {})
        assert resposta(r) == (403, {"erro": "Sua conta não tem acesso a esta área."}), (metodo, rota)


@pytest.mark.parametrize("mudanca", ["tipo = 'mentor'", "acesso_encerrado_em = now()"], ids=["mentor", "encerrada"])
async def test_retirar_o_consentimento_vale_para_toda_conta(mudanca: str, entrar: Entrar, pool: Pool, con: Con) -> None:
    cliente, acesso, _ = await entrar("ana@exemplo.com")
    await registrar_consentimento(pool, acesso.usuario_id)
    await con.execute(f"update users set {mudanca}")
    r = await cliente.http.delete("/api/assistente", headers=cliente.headers)
    assert (r.status_code, r.json()["consentido"]) == (200, False)
    assert await con.fetchval("select revogado_em is not null from consentimentos_ia")


# Edição simultânea: a versão em que o texto de cada seção se baseou

CHAVE2 = "chave-de-teste-0002"
ALTERADA = (
    409,
    {
        "erro": "Esta seção mudou depois que você a abriu. O seu texto não foi gravado.",
        "motivo": "secao_alterada",
    },
)
OUTRO = (
    409,
    {"erro": "Este plano mudou de lugar. O seu texto não foi gravado.", "motivo": "outro_documento"},
)
FORA = (
    409,
    {"erro": "Você não participa mais desta equipe. O texto não foi gravado.", "motivo": "fora_da_equipe"},
)
PERFIL = {
    "nome": "Caio Torres",
    "startup": "Maré Clara",
    "papel": "Coordenação",
    "cidade": "Fortaleza",
    "telefone": "",
    "maiorDeIdade": True,
}


def versao(r: httpx.Response) -> str:
    assert r.is_success, r.text
    return r.headers["plano-versao"]


async def capa(c: Cliente, plano_id: str, empresa: str, chave: str = "", **cabecalhos: Any) -> httpx.Response:
    return await c.salvar(plano_id, "capa", {"empresa": empresa}, chave, **cabecalhos)


async def empresa(c: Cliente, plano_id: str) -> str:
    return (await c.abrir(plano_id)).json()["capa"]["empresa"]  # type: ignore[no-any-return]


async def gravados(con: Con) -> list[Any]:
    nomes = ("entities.entity_registry", "entities.entity_versions", "ledger.transactions", "idempotency.keys")
    return [await tabela(con, nome) for nome in nomes]


class Equipe:
    """Ana é a representante. Bia começa fora, e entra e sai com os documentos quando o teste pede."""

    def __init__(self, pool: Pool, chaves: Chaves, ana: tuple[Cliente, Acesso], bia: tuple[Cliente, Acesso]) -> None:
        self.pool, self.chaves = pool, chaves
        (self.ana, self.acesso_ana), (self.bia, self.acesso_bia) = ana, bia

    async def criar(self) -> None:
        r = await self.ana.gravar("PUT", "/api/jornada", {"perfil": PERFIL, "trilha": "tracao"}, None)
        assert r.status_code == 200
        r = await self.ana.gravar("POST", "/api/equipe", b"", None)
        assert r.status_code == 201
        self.id = UUID(r.json()["id"])

    async def bia_entra(self) -> None:
        await entrar_na_equipe(self.pool, self.chaves, self.id, self.acesso_bia)

    async def bia_sai(self) -> None:
        await deixar_a_equipe(self.pool, self.chaves, self.acesso_bia)


@pytest.fixture
async def equipe(entrar: Entrar, pool: Pool, chaves: Chaves) -> Equipe:
    ana, bia = (await entrar("ana@exemplo.com"))[:2], (await entrar("bia@exemplo.com"))[:2]
    equipe = Equipe(pool, chaves, ana, bia)
    await equipe.criar()
    return equipe


async def test_abrir_criar_e_gravar_devolvem_a_versao_tambem_no_reenvio(ana: Cliente, con: Con) -> None:
    criado = await ana.criar({"nome": "A"}, CHAVE)
    plano_id = criado.json()["id"]
    entity_id = await con.fetchval("select entity_id from entities.entity_registry")
    assert versao(criado) == versao(await ana.abrir(plano_id)) == f"{entity_id}.1"
    assert versao(await capa(ana, plano_id, "Sol", CHAVE2)) == versao(await ana.abrir(plano_id)) == f"{entity_id}.2"
    await capa(ana, plano_id, "Lua")
    # A versão é a do texto que vem no corpo, e não a atual.
    assert versao(await ana.criar({"nome": "A"}, CHAVE)) == f"{entity_id}.1"
    assert versao(await capa(ana, plano_id, "Sol", CHAVE2)) == f"{entity_id}.2"
    assert "plano-versao" not in (await ana.listar()).headers


# Com e sem login: a única conta local também pode estar aberta em duas janelas.
@pytest.mark.parametrize("quem", ["com login", "sem login"])
async def test_secoes_diferentes_gravam_da_mesma_base_e_a_mesma_secao_nao(
    quem: str, entrar: Entrar, subir: Subir, con: Con, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.set_level(logging.DEBUG)
    com_login = quem == "com login"
    cliente = (await entrar("ana@exemplo.com"))[0] if com_login else Cliente(await subir(AUTH_DESATIVADA="1"))
    criado = await cliente.criar({"nome": "A"})
    plano_id, base = criado.json()["id"], versao(criado)
    nova = versao(await capa(cliente, plano_id, "Da colega", base=base))
    assert (await cliente.salvar(plano_id, "sumario", {"setor": "Pesca"}, base=base)).status_code == 200

    antes = await gravados(con)
    r = await capa(cliente, plano_id, "Texto sigiloso", CHAVE, base=base)
    assert resposta(r) == ALTERADA
    assert "retry-after" not in r.headers and "plano-versao" not in r.headers
    assert await gravados(con) == antes
    recusa = (await tabela(con, "audit.agent_action_log"))[-1]
    assert (recusa["action_name"], recusa["outcome"], recusa["metadata"]) == (
        "plano.salvar_secao",
        "denied",
        {"motivo": "secao_alterada"},
    )
    assert "sigiloso" not in caplog.text and "Da colega" not in caplog.text

    # A mesma chave é avaliada de novo com a base nova. Depois de gravar, ela repete o resultado com qualquer base.
    salvo = await capa(cliente, plano_id, "Texto sigiloso", CHAVE, base=nova)
    assert (salvo.status_code, salvo.json()["sumario"]["setor"]) == (200, "Pesca")
    for outra in (base, versao(salvo), None):
        repetido = await capa(cliente, plano_id, "Texto sigiloso", CHAVE, base=outra)
        assert (repetido.json(), versao(repetido)) == (salvo.json(), versao(salvo))


async def test_a_versao_de_um_reenvio_nunca_esconde_o_texto_de_um_colega(equipe: Equipe) -> None:
    await equipe.bia_entra()
    criado = await equipe.ana.criar({"nome": "A"})
    plano_id = criado.json()["id"]
    await capa(equipe.ana, plano_id, "De Ana", CHAVE, base=versao(criado))
    aberta = versao(await equipe.bia.abrir(plano_id))
    assert (await capa(equipe.bia, plano_id, "De Bia", base=aberta)).status_code == 200
    # O reenvio de Ana dá certo, e a gravação seguinte dela, a partir dele, vê que Bia mudou a seção.
    repetido = await capa(equipe.ana, plano_id, "De Ana", CHAVE, base=versao(criado))
    assert repetido.json()["capa"]["empresa"] == "De Ana"
    assert resposta(await capa(equipe.ana, plano_id, "De Ana, mais", base=versao(repetido))) == ALTERADA
    assert await empresa(equipe.ana, plano_id) == "De Bia"


async def test_versao_inexistente_ou_ausente_conflita_e_o_mesmo_texto_grava(ana: Cliente) -> None:
    criado = await ana.criar({"nome": "A"})
    plano_id, base = criado.json()["id"], versao(criado)
    entity_id = base.partition(".")[0]
    await capa(ana, plano_id, "Sol")
    for inexistente in (f"{entity_id}.3", f"{entity_id}.999999999"):
        assert resposta(await capa(ana, plano_id, "Lua", base=inexistente)) == ALTERADA
    de_nenhum = f"{'0' * 8}-0000-4000-8000-{'0' * 12}.1"
    assert resposta(await capa(ana, plano_id, "Lua", base=de_nenhum)) == OUTRO
    # O mesmo texto dos dois lados: não há o que perder.
    assert (await capa(ana, plano_id, "Sol", base=f"{entity_id}.9")).status_code == 200
    # Sem a base, não há como saber: nem o mesmo texto passa.
    assert [resposta(await capa(ana, plano_id, texto, base=None)) for texto in ("Sem base", "Sol")] == [ALTERADA] * 2


async def test_a_comparacao_usa_a_forma_gravada_e_nao_a_do_pedido(ana: Cliente) -> None:
    criado = await ana.criar({"nome": "A"})
    plano_id, base = criado.json()["id"], versao(criado)
    # Outra janela regravou os padrões, sem mudar o texto.
    assert (await ana.salvar(plano_id, "capa", {}, base=base)).status_code == 200
    assert (await capa(ana, plano_id, "Sol", base=base)).status_code == 200
    # Ordem das chaves e campos com o valor padrão não fazem diferença.
    await ana.salvar(plano_id, "avaliacoes", {"capa": "Bom", "mercado": "Regular"})
    corpos: list[tuple[str, Any]] = [
        ("capa", {"cliente": "", "empresa": "Sol", "desconhecido": 1}),
        ("avaliacoes", {"mercado": "Regular", "capa": "Bom"}),
    ]
    for secao, corpo in corpos:
        assert (await ana.salvar(plano_id, secao, corpo, base=base)).status_code == 200


@pytest.mark.parametrize(
    "cabecalhos",
    [
        {"base": ""},
        {"base": "1"},
        {"base": "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"},
        {"base": "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11.0"},
        {"base": "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11.-1"},
        {"base": "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11.9999999999"},
        {"base": "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11.1, 0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11.2"},
        {"pendentes": ""},
        {"pendentes": "curta"},
        {"pendentes": f"{CHAVE},"},
        {"pendentes": ",".join(f"{CHAVE}-{n}" for n in range(21))},
    ],
)
async def test_cabecalho_malformado_devolve_400_e_nao_grava(cabecalhos: dict[str, str], api: Cliente, con: Con) -> None:
    plano = await novo(api)
    antes = await gravados(con)
    status, corpo = resposta(await capa(api, plano["id"], "Sol", **cabecalhos))
    nome = "Plano-Base" if "base" in cabecalhos else "Plano-Pendentes"
    assert status == 400 and nome in corpo["erro"]
    assert await gravados(con) == antes


async def test_gravacao_sem_resposta_seguida_de_outra_nao_e_conflito(ana: Cliente) -> None:
    criado = await ana.criar({"nome": "A"})
    plano_id, base = criado.json()["id"], versao(criado)
    await capa(ana, plano_id, "Primeira", CHAVE, base=base)
    await ana.salvar(plano_id, "sumario", {"setor": "Pesca"}, CHAVE2, base=base)
    # A chave de outra seção, ou uma que o servidor não conhece, não prova nada.
    desconhecida = "chave-nunca-usada-01"
    for pendentes in (CHAVE2, desconhecida):
        assert resposta(await capa(ana, plano_id, "Segunda", base=base, pendentes=pendentes)) == ALTERADA
    pendentes = f"{desconhecida}, {CHAVE},{CHAVE2}"
    assert (await capa(ana, plano_id, "Segunda", base=base, pendentes=pendentes)).status_code == 200
    # Depois de outra gravação da mesma seção, a pendente já não basta.
    assert resposta(await capa(ana, plano_id, "Terceira", base=base, pendentes=pendentes)) == ALTERADA


async def test_chave_pendente_nao_encobre_o_texto_de_um_colega_nem_vale_para_outro_plano(equipe: Equipe) -> None:
    await equipe.bia_entra()
    criado, outro = await equipe.ana.criar({"nome": "A"}), await equipe.ana.criar({"nome": "B"})
    plano_id, base = criado.json()["id"], versao(criado)
    await capa(equipe.ana, plano_id, "De Ana", CHAVE, base=base)
    # Bia grava por cima do texto que Ana já gravou, sem saber.
    await capa(equipe.bia, plano_id, "De Bia", base=versao(await equipe.bia.abrir(plano_id)))
    assert resposta(await capa(equipe.ana, plano_id, "De Ana 2", base=base, pendentes=CHAVE)) == ALTERADA

    outro_id = outro.json()["id"]
    await capa(equipe.bia, outro_id, "De Bia")
    assert resposta(await capa(equipe.ana, outro_id, "De Ana", base=versao(outro), pendentes=CHAVE)) == ALTERADA


async def test_aba_aberta_antes_da_passagem_continua_a_gravar(equipe: Equipe) -> None:
    bia = equipe.bia
    criado = await bia.criar({"nome": "Da Bia"})
    plano_id, base = criado.json()["id"], versao(criado)
    # A base da capa é anterior à versão copiada: só a conta pessoal a guarda.
    await bia.salvar(plano_id, "sumario", {"setor": "Pesca"}, base=base)
    await bia.salvar(plano_id, "fofa", {"forcas": ["Equipe"]}, CHAVE, base=base)
    await equipe.bia_entra()
    assert versao(await bia.abrir(plano_id)).partition(".")[0] != base.partition(".")[0]
    assert (await capa(bia, plano_id, "Sol", base=base)).status_code == 200
    # A gravação sem resposta, feita na conta pessoal, também conta.
    fofa = {"forcas": ["Equipe", "Marca"]}
    assert resposta(await bia.salvar(plano_id, "fofa", fofa, base=base)) == ALTERADA
    r = await bia.salvar(plano_id, "fofa", fofa, base=base, pendentes=CHAVE)
    assert r.status_code == 200
    # O que um colega mudou depois continua protegido, e a base pessoal só vale para quem trouxe o plano.
    await equipe.ana.salvar(plano_id, "sumario", {"setor": "Turismo"})
    assert resposta(await bia.salvar(plano_id, "sumario", {"setor": "Moda"}, base=base)) == ALTERADA
    assert resposta(await equipe.ana.salvar(plano_id, "parecer", {"texto": "Bom"}, base=base)) == OUTRO


async def test_reenvio_depois_da_passagem_devolve_uma_versao_que_serve_de_base(equipe: Equipe) -> None:
    bia = equipe.bia
    criado = await bia.criar({"nome": "Da Bia"})
    plano_id = criado.json()["id"]
    pessoal = versao(await capa(bia, plano_id, "Sol", CHAVE, base=versao(criado)))
    await equipe.bia_entra()
    repetido = await capa(bia, plano_id, "Sol", CHAVE, base=versao(criado))
    assert versao(repetido) == pessoal
    assert (await capa(bia, plano_id, "Lua", base=versao(repetido))).status_code == 200


async def test_entrada_durante_a_gravacao_confere_a_base_na_copia(equipe: Equipe, con: Con) -> None:
    criado = await equipe.bia.criar({"nome": "Da Bia"})
    plano_id = criado.json()["id"]
    await capa(equipe.bia, plano_id, "Sol")
    pessoal = await abrir_conta(equipe.pool, equipe.chaves, equipe.acesso_bia)
    da_equipe = await abrir_conta(equipe.pool, equipe.chaves, equipe.acesso_ana)

    async def entra() -> None:
        await participar(con, equipe.id, equipe.acesso_bia.usuario_id)
        participacao = await con.fetchval("select id from equipe_pessoas order by entrada_em desc limit 1")
        await levar_documentos(con, equipe.chaves, pessoal, da_equipe, participacao)

    gravacao = capa(equipe.bia, plano_id, "Lua", CHAVE, base=versao(criado))
    assert resposta(await mudar_durante(con, equipe.acesso_bia.usuario_id, gravacao, entra)) == ALTERADA
    assert (await equipe.bia.salvar(plano_id, "fofa", {"forcas": ["Marca"]}, base=versao(criado))).status_code == 200
    assert await empresa(equipe.ana, plano_id) == "Sol"


async def test_mesma_versao_de_outra_conta_nao_e_aceita(entrar: Entrar) -> None:
    ana, bia = (await entrar("ana@exemplo.com"))[0], (await entrar("bia@exemplo.com"))[0]
    da_ana, da_bia = await ana.criar({"nome": "A"}), await bia.criar({"nome": "B"})
    assert versao(da_ana).endswith(".1") and versao(da_bia).endswith(".1")
    plano_id = da_bia.json()["id"]
    assert resposta(await capa(bia, plano_id, "Sol", base=versao(da_ana))) == OUTRO
    # Nem a de outro plano da mesma conta.
    outro = await bia.criar({"nome": "C"})
    assert resposta(await capa(bia, plano_id, "Sol", base=versao(outro))) == OUTRO
    # Mesmo que o texto seja igual ao gravado.
    assert resposta(await capa(bia, plano_id, "", base=versao(outro))) == OUTRO
    # Uma gravação própria deste plano não valida a base de outro.
    await capa(bia, plano_id, "Mar", CHAVE)
    assert resposta(await capa(bia, plano_id, "Sol", base=versao(outro), pendentes=CHAVE)) == OUTRO


@pytest.mark.parametrize("presente", [True, False], ids=["plano na conta pessoal", "plano só na equipe"])
async def test_aba_de_quem_saiu_recebe_fora_da_equipe(presente: bool, equipe: Equipe, con: Con) -> None:
    bia = equipe.bia
    plano_id = (await (bia if presente else equipe.ana).criar({"nome": "A"})).json()["id"]
    await equipe.bia_entra()
    na_equipe = await capa(bia, plano_id, "Da equipe", CHAVE)
    await equipe.bia_sai()

    antes = await gravados(con)
    base = versao(na_equipe)
    recusadas = [
        await capa(bia, plano_id, "Texto da equipe", base=base),
        await capa(bia, plano_id, "Texto da equipe", base=base, pendentes=CHAVE),
        await capa(bia, plano_id, "Texto da equipe", base=None),
        # O mesmo texto que já está na conta pessoal também é recusado: a aba seguiria com uma versão de lá.
        await capa(bia, plano_id, "", base=base),
        # A chave usada na equipe.
        await capa(bia, plano_id, "Da equipe", CHAVE, base=base),
        await capa(bia, plano_id, "Da equipe", CHAVE, base=None),
    ]
    assert [resposta(r) for r in recusadas] == [FORA] * 6
    assert await gravados(con) == antes
    assert await empresa(equipe.ana, plano_id) == "Da equipe"
    if not presente:
        assert resposta(await bia.abrir(plano_id)) == NAO_ENCONTRADO
        return

    # Relido na conta pessoal, o plano volta a gravar. A chave da equipe continua recusada, também como pendente: o
    # texto que a segue foi escrito lá.
    propria = versao(await bia.abrir(plano_id))
    assert resposta(await capa(bia, plano_id, "Da equipe", CHAVE, base=propria)) == FORA
    assert resposta(await capa(bia, plano_id, "Só minha", base=propria, pendentes=f"{CHAVE2},{CHAVE}")) == FORA
    assert await empresa(bia, plano_id) == ""
    assert (await capa(bia, plano_id, "Só minha", base=propria, pendentes=CHAVE2)).status_code == 200
    assert await empresa(equipe.ana, plano_id) == "Da equipe"


async def test_quem_sai_edita_e_volta_nao_grava_pela_aba_antiga_na_copia_anterior(equipe: Equipe, con: Con) -> None:
    bia = equipe.bia
    plano_id = (await bia.criar({"nome": "Da Bia"})).json()["id"]
    await equipe.bia_entra()
    await equipe.bia_sai()
    fora = await capa(bia, plano_id, "Fora", base=versao(await bia.abrir(plano_id)))
    await equipe.bia_entra()
    antes = await gravados(con)
    # O endereço da aba é o da primeira cópia, e a base é a do original, que agora tem outra.
    recusadas = [
        await capa(bia, plano_id, "Fora, mais", base=versao(fora)),
        # Nem em uma seção que está igual nas duas: o documento é outro.
        await bia.salvar(plano_id, "parecer", {"texto": "Bom"}, base=versao(fora)),
        # Nem com o texto que já está lá: a resposta traria a versão da cópia, e a gravação seguinte passaria.
        await capa(bia, plano_id, "", base=versao(fora)),
    ]
    assert [resposta(r) for r in recusadas] == [OUTRO] * 3
    # Sem a base, não há como saber de qual documento é o texto.
    assert resposta(await capa(bia, plano_id, "Fora, mais", base=None)) == FORA
    assert await gravados(con) == antes
    # Relida, a cópia anterior grava como qualquer plano da equipe.
    assert (await capa(bia, plano_id, "Da equipe", base=versao(await bia.abrir(plano_id)))).status_code == 200


async def test_quem_trocou_de_equipe_nao_leva_o_texto_da_anterior(equipe: Equipe, entrar: Entrar, con: Con) -> None:
    bia = equipe.bia
    plano_id = (await bia.criar({"nome": "Da Bia"})).json()["id"]
    so_na_primeira = (await equipe.ana.criar({"nome": "De Ana"})).json()["id"]
    await equipe.bia_entra()
    antiga = versao(await capa(bia, plano_id, "Da primeira", CHAVE))
    de_ana = versao(await bia.abrir(so_na_primeira))
    await equipe.bia_sai()
    caio = (await entrar("caio@exemplo.com"))[:2]
    segunda = Equipe(equipe.pool, equipe.chaves, caio, (bia, equipe.acesso_bia))
    await segunda.criar()
    await segunda.bia_entra()

    antes = await gravados(con)
    nova = versao(await bia.abrir(plano_id))
    recusadas = [
        await capa(bia, plano_id, "Da primeira, mais", base=antiga),
        await capa(bia, plano_id, "", base=antiga),
        await capa(bia, plano_id, "Da primeira", CHAVE, base=nova),
        await capa(bia, plano_id, "Da primeira, mais", base=nova, pendentes=CHAVE),
        await capa(bia, plano_id, "Da primeira, mais", base=None),
        await capa(bia, so_na_primeira, "De Ana, mais", base=de_ana),
    ]
    assert [resposta(r) for r in recusadas] == [FORA] * 6
    assert await gravados(con) == antes
    # Na equipe atual, tudo segue como para qualquer pessoa.
    assert (await capa(bia, plano_id, "Da segunda", base=nova)).status_code == 200
    assert resposta(await capa(bia, plano_id, "Outra", base=nova)) == ALTERADA


async def test_equipe_desfeita_a_aba_no_plano_de_um_colega_nao_grava_no_antigo_da_representante(
    equipe: Equipe, con: Con, banco: str, pasta_de_chaves: Path
) -> None:
    conta = await abrir_conta(equipe.pool, equipe.chaves, equipe.acesso_bia)
    async with com_conta(equipe.pool, conta.account_hash) as tx:
        await gravar_plano(tx, conta, equipe.chaves, plano_padrao("De Bia", "p1"), 201)
    await equipe.bia_entra()
    aba = versao(await capa(equipe.ana, "p1", "De Bia, editado"))
    await desfazer_equipe(equipe.pool, equipe.chaves, equipe.id)
    # O plano antigo de Ana, com o mesmo id, só agora é convertido.
    await con.execute(
        "insert into planos (id, nome, empresa, criado_em, atualizado_em, usuario_id)"
        " values ('p1', 'De Ana', '', now(), now(), $1)",
        equipe.acesso_ana.usuario_id,
    )
    async with criar_pool(Config(banco, None, False, str(pasta_de_chaves))) as superusuario:
        assert (await migrar_legados(superusuario, equipe.chaves)).inseridos == 1
    antigo = (await equipe.ana.abrir("p1")).json()
    assert antigo["nome"] == "De Ana"

    for base in (aba, None):
        assert resposta(await capa(equipe.ana, "p1", "De Bia, mais", base=base)) == FORA
    assert (await equipe.ana.abrir("p1")).json() == antigo


async def test_duas_gravacoes_simultaneas_da_mesma_secao_terminam_com_uma_so(equipe: Equipe, con: Con) -> None:
    await equipe.bia_entra()
    criado = await equipe.ana.criar({"nome": "A"})
    plano_id, base = criado.json()["id"], versao(criado)
    async with con.transaction():
        await con.execute("select from entities.entity_registry for update")
        gravacoes = [
            asyncio.create_task(capa(cliente, plano_id, texto, base=base))
            for cliente, texto in ((equipe.ana, "De Ana"), (equipe.bia, "De Bia"))
        ]
        # As duas transações abertas, à espera da linha do plano.
        async with asyncio.timeout(10):
            while 2 > await con.fetchval(
                "select count(*) from pg_locks where locktype in ('transactionid', 'tuple') and not granted"
            ):
                await asyncio.sleep(0.02)
    respostas = await asyncio.wait_for(asyncio.gather(*gravacoes), 10)
    (salva,) = [r for r in respostas if r.status_code == 200]
    (recusada,) = [r for r in respostas if r.status_code != 200]
    assert resposta(recusada) == ALTERADA
    assert (await equipe.ana.abrir(plano_id)).json() == salva.json()
