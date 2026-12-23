"""`plans.test.ts`, `repositorio-padrao.test.ts` e o bloco de planos de `com-usuario.test.ts` portados."""

import asyncio
import json
import logging
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import AsyncExitStack
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import asyncpg
import httpx
import pytest
from conftest import ENV, ORIGEM, SEGREDO, Con, tabela

from criarce.app import criar_app
from criarce.banco import Pool
from criarce.config import ler_config
from criarce.erros import ChaveMestraError
from criarce.login.bearer import emitir_token
from criarce.login.cripto import hash_token
from criarce.login.sessoes import Acesso, criar_sessao, encerrar_sessao
from criarce.planos.rotas import chaves_do_app
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta
from criarce.seguranca.envelope import selar_json

FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
CHAVE = "chave-de-teste-0001"
NAO_ENCONTRADO = (404, {"erro": "Plano não encontrado"})
FALHA = (500, {"erro": "Não foi possível concluir a operação. Tente novamente em instantes."})
INDISPONIVEL = (503, {"erro": "Banco de dados indisponível. Tente novamente em instantes."})


class Cliente:
    """Pede como a interface: Bearer, origem do app e uma chave nova por gravação."""

    def __init__(self, http: httpx.AsyncClient, token: str | None = None, origem: str = ORIGEM) -> None:
        self.http = http
        self.headers = {"origin": origem, **({"authorization": f"Bearer {token}"} if token else {})}

    async def gravar(self, metodo: str, url: str, corpo: Any, chave: str | None = "") -> httpx.Response:
        # Com escapes, como o navegador manda um surrogate solto.
        conteudo = corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode()
        chaves = {} if chave is None else {"idempotency-key": chave or uuid.uuid4().hex}
        return await self.http.request(metodo, url, content=conteudo, headers={**self.headers, **chaves})

    async def criar(self, corpo: Any, chave: str | None = "") -> httpx.Response:
        return await self.gravar("POST", "/api/plans", corpo, chave)

    async def salvar(self, plano_id: str, secao: str, corpo: Any, chave: str | None = "") -> httpx.Response:
        return await self.gravar("PATCH", f"/api/plans/{plano_id}/sections/{secao}", corpo, chave)

    async def abrir(self, plano_id: str) -> httpx.Response:
        return await self.http.get(f"/api/plans/{plano_id}", headers=self.headers)

    async def listar(self) -> httpx.Response:
        return await self.http.get("/api/plans", headers=self.headers)


type Subir = Callable[..., Awaitable[httpx.AsyncClient]]
type Entrar = Callable[[str], Awaitable[tuple[Cliente, Acesso, str]]]


@pytest.fixture
async def subir(url_app: str, chaves: Chaves, pasta_de_chaves: Path) -> AsyncIterator[Subir]:
    async with AsyncExitStack() as pilha:

        async def _subir(**env: str) -> httpx.AsyncClient:
            app = criar_app(ler_config({**ENV, "DATABASE_URL": url_app, "CHAVES_DIR": str(pasta_de_chaves), **env}))
            await pilha.enter_async_context(app.router.lifespan_context(app))
            transporte = httpx.ASGITransport(app=app)
            return await pilha.enter_async_context(httpx.AsyncClient(transport=transporte, base_url="http://localhost"))

        yield _subir


# Com o login desativado, como em `plans.test.ts`.
@pytest.fixture
async def api(subir: Subir) -> Cliente:
    return Cliente(await subir(AUTH_DESATIVADA="1"))


@pytest.fixture
async def entrar(subir: Subir, pool: Pool, con: Con) -> Entrar:
    http = await subir()

    async def _entrar(email: str) -> tuple[Cliente, Acesso, str]:
        usuario = await con.fetchval(
            "insert into users (email) values ($1) on conflict (email) do update set email = $1 returning id", email
        )
        sessao = await criar_sessao(pool, usuario)
        acesso = Acesso(usuario, hash_token(sessao))
        return Cliente(http, emitir_token(acesso, SEGREDO, datetime.now(UTC))), acesso, sessao

    return _entrar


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
        await api.salvar("abc", "capa", {"empresa": "X"}),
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
    assert registros(caplog) == ["Plano gravado fora do formato {'name': 'ValidationError'}"]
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
    respostas = await asyncio.wait_for(
        asyncio.gather(*(ana.salvar(plano["id"], secao, corpo(secao, n)) for secao, n in pedidos)), 60
    )
    assert [r.status_code for r in respostas] == [200] * 20

    # Cada resposta é a versão que o pedido gravou, com o que ele mandou; a última tem uma gravação de cada seção.
    por_data = sorted((r.json() for r in respostas), key=lambda p: p["atualizadoEm"])
    assert len({p["atualizadoEm"] for p in por_data}) == 20
    final = (await ana.abrir(plano["id"])).json()
    assert final == por_data[-1]
    ultima = {
        secao: r.json()
        for (secao, _), r in sorted(zip(pedidos, respostas, strict=True), key=lambda x: x[1].json()["atualizadoEm"])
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
