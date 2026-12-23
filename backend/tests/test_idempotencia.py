"""`executor.test.ts` portado."""

import asyncio
import uuid
from collections import Counter
from collections.abc import Awaitable, Callable
from dataclasses import replace
from typing import Any
from uuid import UUID

import asyncpg
import pytest
from conftest import Con, tabela

from criarce.banco import Conexao, Pool
from criarce.erros import BancoIndisponivel
from criarce.idempotencia import (
    Divergente,
    Efeito,
    EmAndamento,
    Evento,
    Gravado,
    Pedido,
    Pendente,
    Recusa,
    auditar_recusa,
    executar,
)
from criarce.login.sessoes import Acesso
from criarce.seguranca.canonico import hash_requisicao
from criarce.seguranca.chaves import derivar_chaves
from criarce.seguranca.conta import Conta, abrir_conta

HASH = "0" * 64
CHAVES = derivar_chaves(b"\x01" * 32)
ACESSO = Acesso(UUID("0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"), "5" * 64)
PEDIDO = Pedido("plano.criar", "chave-de-teste-0001", {"nome": "Padaria"})
CHAVE, LEDGER, AUDITORIA = "idempotency.keys", "ledger.transactions", "audit.agent_action_log"
ENTIDADES, VERSOES, EVENTOS = "entities.entity_registry", "entities.entity_versions", "ledger.outbox_events"


@pytest.fixture
async def conta(pool: Pool) -> Conta:
    return await abrir_conta(pool, CHAVES, ACESSO)


INSERIR_VERSAO = (
    "insert into entities.entity_versions (account_hash, entity_id, version, canonical_fingerprint, payload_jsonb,"
    " status_at_version, created_by_actor) values ($1, $2, 1, $3, '{}', 'active', 'teste')"
)


class Criar:
    """Insere uma entidade e a versão 1, como o repositório de planos, e conta as execuções."""

    def __init__(self, conta: Conta, antes: Callable[[Conexao], Awaitable[Any]] | None = None) -> None:
        self.conta = conta
        self.antes = antes
        self.vezes = 0

    async def __call__(self, tx: Conexao) -> Efeito | Recusa:
        self.vezes += 1
        if self.antes:
            await self.antes(tx)
        id_ = uuid.uuid4()
        await tx.execute(
            "insert into entities.entity_registry (account_hash, entity_id, canonical_fingerprint, payload_jsonb,"
            " entity_type, natural_key_hash) values ($1, $2, $3, '{}', 'plano', $4)",
            self.conta.account_hash,
            id_,
            HASH,
            id_.hex * 2,
        )
        await tx.execute(INSERIR_VERSAO, self.conta.account_hash, id_, HASH)
        evento = Evento("plano.criado", {"entityId": str(id_)})
        return Efeito(id_, 1, 201, None, HASH, {"secao": "criacao"}, evento)


@pytest.fixture
def criar(conta: Conta) -> Criar:
    return Criar(conta)


async def semear(con: Con, conta: Conta, state: str, prazo: str | None = None, **campos: Any) -> None:
    linha = {
        "account_hash": conta.account_hash,
        "operation": PEDIDO.operacao,
        "idempotency_key": PEDIDO.chave,
        "request_hash": hash_requisicao(conta.dek, PEDIDO.operacao, PEDIDO.conteudo),
        "state": state,
        **campos,
    }
    marcas = ", ".join(f"${i + 1}" for i in range(len(linha)))
    prazo_sql = f"now() + interval '{prazo}'" if prazo else "null"
    await con.execute(
        f"insert into idempotency.keys ({', '.join(linha)}, locked_until) values ({marcas}, {prazo_sql})",
        *linha.values(),
    )


async def auditoria(con: Con) -> list[str]:
    return [linha["outcome"] for linha in await tabela(con, AUDITORIA)]


async def chave_gravada(con: Con) -> dict[str, Any]:
    return (await tabela(con, CHAVE))[0]


def contem(linha: dict[str, Any], **esperado: Any) -> None:
    assert {campo: linha[campo] for campo in esperado} == esperado


async def test_a_mesma_chave_duas_vezes_da_o_mesmo_resultado_1_transacao_1_evento(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    correlacao = uuid.uuid4()
    primeiro = await executar(pool, conta, replace(PEDIDO, correlation_id=correlacao), criar)
    segundo = await executar(pool, conta, PEDIDO, criar)

    (entidade,) = await tabela(con, ENTIDADES)
    id_ = entidade["entity_id"]
    assert primeiro == Gravado("executado", 201, id_, 1)
    assert segundo == Gravado("repetido", 201, id_, 1)
    assert criar.vezes == 1

    (transacao,) = await tabela(con, LEDGER)
    contem(
        transacao,
        account_hash=conta.account_hash,
        operation=PEDIDO.operacao,
        idempotency_key=PEDIDO.chave,
        entity_id=id_,
        correlation_id=correlacao,
        causation_id=None,
        actor_type="user",
        actor_id=ACESSO.sessao_hash,
        status="committed",
        payload_delta={"secao": "criacao"},
        before_state_hash=None,
        after_state_hash=HASH,
    )
    (evento,) = await tabela(con, EVENTOS)
    contem(evento, tx_id=transacao["tx_id"], event_type="plano.criado", payload={"entityId": str(id_)})
    contem(
        await chave_gravada(con),
        state="succeeded",
        response_status=201,
        response_body={"entityId": str(id_), "versao": 1},
        tx_id=transacao["tx_id"],
        attempt_count=1,
        locked_until=None,
        last_error_code=None,
    )
    assert await auditoria(con) == ["executed", "replayed"]


async def test_10_pedidos_simultaneos_com_a_mesma_chave_executam_o_efeito_uma_vez(
    pool: Pool, con: Con, conta: Conta
) -> None:
    # A pausa mantém o primeiro claim aberto enquanto os outros chegam ao índice único.
    criar = Criar(conta, lambda tx: tx.execute("select pg_sleep(0.2)"))
    resultados = await asyncio.gather(*(executar(pool, conta, PEDIDO, criar) for _ in range(10)))
    assert criar.vezes == 1
    gravados = [r for r in resultados if isinstance(r, Gravado)]
    assert Counter(r.tipo for r in gravados) == {"executado": 1, "repetido": 9}
    assert len({r.entity_id for r in gravados}) == 1
    assert len(await tabela(con, ENTIDADES)) == len(await tabela(con, LEDGER)) == 1
    assert Counter(await auditoria(con)) == {"executed": 1, "replayed": 9}


async def test_se_o_primeiro_de_dois_pedidos_simultaneos_falha_o_que_esperava_executa(
    pool: Pool, con: Con, conta: Conta
) -> None:
    async def antes(tx: Conexao) -> None:
        primeira = criar.vezes == 1
        await tx.execute("select pg_sleep(0.1)")
        if primeira:
            raise RuntimeError("queda")

    criar = Criar(conta, antes)
    resultados = await asyncio.gather(*(executar(pool, conta, PEDIDO, criar) for _ in range(2)), return_exceptions=True)
    assert sorted(type(r).__name__ for r in resultados) == ["Gravado", "RuntimeError"]
    assert [t["status"] for t in await tabela(con, LEDGER)] == ["committed"]
    assert sorted(await auditoria(con)) == ["error", "executed"]


async def test_mesma_chave_com_outro_conteudo_e_divergente_sem_efeito(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    await executar(pool, conta, PEDIDO, criar)
    assert await executar(pool, conta, replace(PEDIDO, conteudo={"nome": "Oficina"}), criar) == Divergente()
    assert criar.vezes == 1
    assert len(await tabela(con, LEDGER)) == 1
    assert await auditoria(con) == ["executed", "conflict_mismatch"]


@pytest.mark.parametrize("state", ["processing", "awaiting_approval", "failed_retryable", "failed_terminal"])
async def test_a_divergencia_vem_antes_do_estado(state: str, pool: Pool, con: Con, conta: Conta, criar: Criar) -> None:
    await semear(con, conta, state, "-1 second", request_hash=HASH, attempt_count=5)
    antes = await chave_gravada(con)
    assert await executar(pool, conta, PEDIDO, criar) == Divergente()
    assert criar.vezes == 0
    assert await chave_gravada(con) == antes


async def test_processing_com_lease_vencido_e_retomado_com_mais_uma_tentativa_e_uma_transacao(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    await semear(con, conta, "processing", "-1 second")
    r = await executar(pool, conta, PEDIDO, criar)
    assert isinstance(r, Gravado) and (r.tipo, r.status) == ("executado", 201)
    contem(await chave_gravada(con), state="succeeded", attempt_count=2, locked_until=None)
    assert len(await tabela(con, LEDGER)) == 1
    assert await auditoria(con) == ["executed"]


async def test_processing_com_lease_valido_responde_em_andamento_sem_efeito(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    await semear(con, conta, "processing", "90 seconds")
    r = await executar(pool, conta, PEDIDO, criar)
    assert isinstance(r, EmAndamento) and 60 < r.esperar_s <= 90
    assert criar.vezes == 0
    assert await tabela(con, LEDGER) == []
    assert await auditoria(con) == ["dedup_blocked"]


async def test_esperar_s_nunca_passa_do_lease_de_2_minutos(pool: Pool, con: Con, conta: Conta, criar: Criar) -> None:
    await semear(con, conta, "processing", "10 minutes")
    assert await executar(pool, conta, PEDIDO, criar) == EmAndamento(120)


async def test_awaiting_approval_fica_pendente_sem_efeito(pool: Pool, con: Con, conta: Conta, criar: Criar) -> None:
    await semear(con, conta, "awaiting_approval")
    assert await executar(pool, conta, PEDIDO, criar) == Pendente()
    assert criar.vezes == 0
    contem(await chave_gravada(con), state="awaiting_approval", attempt_count=1)
    assert await auditoria(con) == ["paused_hitl"]


async def test_failed_retryable_reexecuta_e_na_5a_tentativa_vira_failed_terminal_sem_executar(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    await semear(con, conta, "failed_retryable", attempt_count=4, last_error_code="queda")
    assert isinstance(await executar(pool, conta, PEDIDO, criar), Gravado)
    contem(await chave_gravada(con), state="succeeded", attempt_count=5, last_error_code=None)

    esgotada = replace(PEDIDO, chave="chave-de-teste-0002")
    await semear(con, conta, "failed_retryable", attempt_count=5, idempotency_key=esgotada.chave)
    recusada = Recusa("limite_de_tentativas", 409)
    assert await executar(pool, conta, esgotada, criar) == recusada
    assert await executar(pool, conta, esgotada, criar) == recusada
    assert criar.vezes == 1
    (gravada,) = [c for c in await tabela(con, CHAVE) if c["idempotency_key"] == esgotada.chave]
    contem(gravada, state="failed_terminal", attempt_count=5, locked_until=None, tx_id=None)
    assert len(await tabela(con, LEDGER)) == 1
    assert await auditoria(con) == ["executed", "denied", "replayed"]


async def test_processing_com_lease_vencido_na_5a_tentativa_tambem_vira_failed_terminal(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    await semear(con, conta, "processing", "-1 second", attempt_count=5)
    assert isinstance(await executar(pool, conta, PEDIDO, criar), Recusa)
    assert criar.vezes == 0
    contem(await chave_gravada(con), state="failed_terminal", locked_until=None)


RECUSA = Recusa("plano_inexistente", 404)


class Recusar:
    def __init__(self, antes: Callable[[Conexao], Awaitable[Any]] | None = None) -> None:
        self.antes = antes
        self.vezes = 0

    async def __call__(self, tx: Conexao) -> Efeito | Recusa:
        self.vezes += 1
        if self.antes:
            await self.antes(tx)
        return RECUSA


async def test_recusa_grava_failed_terminal_transacao_rejected_e_auditoria_denied_e_repete_igual(
    pool: Pool, con: Con, conta: Conta
) -> None:
    efeito = Recusar()
    assert await executar(pool, conta, PEDIDO, efeito) == RECUSA
    assert await executar(pool, conta, PEDIDO, efeito) == RECUSA
    assert efeito.vezes == 1
    (transacao,) = await tabela(con, LEDGER)
    contem(transacao, status="rejected", entity_id=None, payload_delta={}, after_state_hash=None)
    contem(
        await chave_gravada(con),
        state="failed_terminal",
        response_status=404,
        response_body=None,
        last_error_code="plano_inexistente",
        tx_id=transacao["tx_id"],
    )
    assert await auditoria(con) == ["denied", "replayed"]
    assert (await tabela(con, AUDITORIA))[0]["metadata"] == {"motivo": "plano_inexistente"}


@pytest.mark.parametrize("captura_erro", [False, True], ids=["insere uma entidade", "captura um erro do banco"])
async def test_efeito_que_escreve_e_depois_recusa_nao_deixa_nada_gravado(
    captura_erro: bool, pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    async def escrever(tx: Conexao) -> None:
        await criar(tx)
        if captura_erro:
            # Versão de uma entidade que não existe: viola a chave estrangeira e aborta a transação.
            with pytest.raises(asyncpg.ForeignKeyViolationError):
                await tx.execute(INSERIR_VERSAO, conta.account_hash, uuid.uuid4(), HASH)

    efeito = Recusar(escrever)
    assert await executar(pool, conta, PEDIDO, efeito) == RECUSA
    assert await executar(pool, conta, PEDIDO, efeito) == RECUSA
    assert efeito.vezes == 1
    assert await tabela(con, ENTIDADES) == await tabela(con, VERSOES) == []
    (transacao,) = await tabela(con, LEDGER)
    contem(transacao, status="rejected", entity_id=None)
    contem(await chave_gravada(con), state="failed_terminal", response_status=404)
    assert await auditoria(con) == ["denied", "replayed"]


async def test_o_efeito_roda_como_app_agent_rw_e_com_o_hash_da_conta(pool: Pool, conta: Conta) -> None:
    visto: list[Any] = []

    async def antes(tx: Conexao) -> None:
        visto.append(await tx.fetchrow("select current_user::text, current_setting('app.account_hash')"))

    await executar(pool, conta, PEDIDO, Recusar(antes))
    assert [tuple(linha) for linha in visto] == [("app_agent_rw", conta.account_hash)]


async def test_excecao_no_efeito_nao_deixa_chave_nem_transacao_e_registra_error_na_auditoria(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    falha = RuntimeError("falhou com ana@exemplo.com")

    async def efeito(tx: Conexao) -> Efeito | Recusa:
        await criar(tx)
        raise falha

    with pytest.raises(RuntimeError) as erro:
        await executar(pool, conta, PEDIDO, efeito)
    assert erro.value is falha
    for nome in (CHAVE, LEDGER, ENTIDADES, EVENTOS):
        assert await tabela(con, nome) == []
    (registro,) = await tabela(con, AUDITORIA)
    contem(
        registro,
        outcome="error",
        tx_id=None,
        idempotency_key=PEDIDO.chave,
        metadata={"codigo": "RuntimeError"},
    )
    assert "ana@exemplo.com" not in str(registro)


async def test_erro_do_banco_no_efeito_vai_para_a_auditoria_so_com_o_codigo(pool: Pool, con: Con, conta: Conta) -> None:
    with pytest.raises(asyncpg.DivisionByZeroError):
        await executar(pool, conta, PEDIDO, Recusar(lambda tx: tx.execute("select 1 / 0")))
    (registro,) = await tabela(con, AUDITORIA)
    contem(registro, outcome="error", metadata={"codigo": "22012"})


async def test_conexao_derrubada_no_efeito_vira_banco_indisponivel_e_o_reenvio_executa(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    async def derrubar(tx: Conexao) -> None:
        await criar(tx)
        await con.execute("select pg_terminate_backend($1)", tx.get_server_pid())
        await tx.execute("select 1")

    with pytest.raises(BancoIndisponivel):
        await executar(pool, conta, PEDIDO, Recusar(derrubar))
    assert await tabela(con, CHAVE) == await tabela(con, ENTIDADES) == []
    assert await auditoria(con) == ["error"]
    assert isinstance(await executar(pool, conta, PEDIDO, criar), Gravado)


async def test_se_a_auditoria_do_erro_tambem_falha_o_erro_original_e_o_que_sobe(
    pool: Pool, con: Con, conta: Conta
) -> None:
    falha = RuntimeError("original")

    async def efeito(_: Conexao) -> Efeito | Recusa:
        raise falha

    # correlation_id é uuid: com este valor, a linha de auditoria é recusada.
    invalido: Any = "invalido"
    with pytest.raises(RuntimeError) as erro:
        await executar(pool, conta, replace(PEDIDO, correlation_id=invalido), efeito)
    assert erro.value is falha
    assert await auditoria(con) == []


async def test_a_mesma_chave_em_contas_ou_operacoes_diferentes_sao_intencoes_independentes(
    pool: Pool, con: Con, conta: Conta, criar: Criar
) -> None:
    outra = await abrir_conta(pool, CHAVES, None)
    resultados = [
        await executar(pool, conta, PEDIDO, criar),
        await executar(pool, outra, PEDIDO, Criar(outra)),
        await executar(pool, conta, replace(PEDIDO, operacao="plano.importar"), criar),
    ]
    assert [isinstance(r, Gravado) and r.tipo for r in resultados] == ["executado"] * 3
    assert len(await tabela(con, LEDGER)) == 3


@pytest.mark.parametrize("chave", ["", "a" * 15, "a" * 129, "chave com espaço 01", f"{PEDIDO.chave}\n"])
async def test_chave_fora_do_formato_lanca_antes_de_abrir_transacao(chave: str) -> None:
    sem_pool: Any = None
    conta = Conta("a" * 64, b"\x01" * 32, "system", "sem-login")
    with pytest.raises(ValueError, match="^Chave de idempotência fora do formato$"):
        await executar(sem_pool, conta, replace(PEDIDO, chave=chave), Recusar())


async def test_auditar_recusa_registra_denied_e_nao_guarda_chave_fora_do_formato(
    pool: Pool, con: Con, conta: Conta
) -> None:
    await auditar_recusa(pool, conta, "plano.criar", "corpo_invalido", PEDIDO.chave)
    await auditar_recusa(pool, conta, "plano.criar", "chave_invalida", "ana@exemplo.com")
    campos = ("action_name", "outcome", "idempotency_key", "metadata")
    assert [tuple(linha[c] for c in campos) for linha in await tabela(con, AUDITORIA)] == [
        ("plano.criar", "denied", PEDIDO.chave, {"motivo": "corpo_invalido"}),
        ("plano.criar", "denied", None, {"motivo": "chave_invalida"}),
    ]
