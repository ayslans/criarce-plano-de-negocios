"""`esquema.test.ts` e `isolamento.test.ts` portados, sobre o banco migrado pelo `migrar`."""

import uuid
from collections.abc import AsyncIterator, Awaitable
from contextlib import asynccontextmanager
from dataclasses import dataclass

import asyncpg
import pytest
from conftest import formar_equipe

from criarce.banco import Pool, com_conta
from criarce.login.sessoes import Acesso
from criarce.planos.repositorio import RepositorioPlanos
from criarce.planos.schema import SECOES
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import abrir_conta, abrir_conta_pessoal

Conexao = "asyncpg.Connection[asyncpg.Record]"

USUARIO = "00000000-0000-4000-8000-000000000001"

# esquema.test.ts


async def colunas(con: Conexao, tabela: str) -> list[str]:
    linhas = await con.fetch(
        "select column_name, data_type, is_nullable from information_schema.columns"
        " where table_schema = 'public' and table_name = $1 order by ordinal_position",
        tabela,
    )
    return [":".join(linha) for linha in linhas]


async def test_cria_as_colunas_de_planos_secoes_avaliacoes_e_alteracoes(con: Conexao) -> None:
    assert await colunas(con, "planos") == [
        "id:text:NO",
        "nome:text:NO",
        "empresa:text:NO",
        "criado_em:timestamp with time zone:NO",
        "atualizado_em:timestamp with time zone:NO",
        "versao_schema:integer:NO",
        "usuario_id:uuid:YES",
    ]
    assert await colunas(con, "plano_secoes") == [
        "plano_id:text:NO",
        "secao:text:NO",
        "dados:jsonb:NO",
        "atualizado_em:timestamp with time zone:NO",
    ]
    assert await colunas(con, "plano_avaliacoes") == [
        "plano_id:text:NO",
        "bloco:text:NO",
        "nota:text:NO",
        "atualizado_em:timestamp with time zone:NO",
    ]
    assert await colunas(con, "plano_alteracoes") == [
        "id:bigint:NO",
        "plano_id:text:NO",
        "secao:text:NO",
        "sessao_hash:text:NO",
        "criado_em:timestamp with time zone:NO",
    ]


async def test_cria_as_colunas_de_users_oauth_accounts_e_sessoes(con: Conexao) -> None:
    assert await colunas(con, "users") == [
        "id:uuid:NO",
        "email:character varying:NO",
        "email_verified:boolean:NO",
        "name:character varying:YES",
        "avatar_url:text:YES",
        "created_at:timestamp with time zone:NO",
        "updated_at:timestamp with time zone:NO",
        "tipo:text:NO",
        "acesso_encerrado_em:timestamp with time zone:YES",
    ]
    assert await colunas(con, "oauth_accounts") == [
        "id:uuid:NO",
        "user_id:uuid:NO",
        "provider:character varying:NO",
        "provider_account_id:character varying:NO",
        "created_at:timestamp with time zone:NO",
        "updated_at:timestamp with time zone:NO",
    ]
    assert await colunas(con, "sessoes") == [
        "token_hash:text:NO",
        "user_id:uuid:NO",
        "expira_em:timestamp with time zone:NO",
        "criado_em:timestamp with time zone:NO",
        "encerrada_em:timestamp with time zone:YES",
    ]


async def inserir_usuario(con: Conexao) -> None:
    await con.execute(f"insert into users (id, email) values ('{USUARIO}', 'ana@exemplo.com')")


async def test_nao_apaga_usuario_que_ainda_e_dono_de_plano(con: Conexao) -> None:
    await inserir_usuario(con)
    await con.execute(f"insert into planos (id, nome, usuario_id) values ('p1', 'a', '{USUARIO}')")
    with pytest.raises(asyncpg.ForeignKeyViolationError):
        await con.execute("delete from users")


async def test_alteracao_exige_secao_conhecida_e_impede_apagar_a_sessao_que_a_fez(con: Conexao) -> None:
    await inserir_usuario(con)
    await con.execute(f"insert into sessoes (token_hash, user_id, expira_em) values ('h1', '{USUARIO}', now())")
    await con.execute("insert into planos (id, nome) values ('p1', 'a')")
    alterar = "insert into plano_alteracoes (plano_id, secao, sessao_hash) values ('p1', $1, 'h1')"
    with pytest.raises(asyncpg.CheckViolationError):
        await con.execute(alterar, "outra")
    for secao in ["criacao", *SECOES]:
        await con.execute(alterar, secao)
    with pytest.raises(asyncpg.ForeignKeyViolationError):
        await con.execute("delete from sessoes")
    await con.execute("delete from planos")
    await con.execute("delete from sessoes")


async def test_indexa_as_chaves_estrangeiras_usadas_no_login(con: Conexao) -> None:
    indices = {linha[0] for linha in await con.fetch("select indexname from pg_indexes where schemaname = 'public'")}
    assert indices >= {
        "idx_oauth_accounts_user_id",
        "sessoes_user_id_idx",
        "planos_usuario_id_idx",
        "plano_alteracoes_plano_id_idx",
        "plano_alteracoes_sessao_hash_idx",
    }


async def test_rejeita_id_de_plano_fora_do_padrao(con: Conexao) -> None:
    with pytest.raises(asyncpg.CheckViolationError):
        await con.execute("insert into planos (id, nome) values ('../x', 'a')")


async def test_rejeita_secao_desconhecida_e_nota_invalida(con: Conexao) -> None:
    await con.execute("insert into planos (id, nome) values ('p1', 'a')")
    with pytest.raises(asyncpg.CheckViolationError):
        await con.execute("insert into plano_secoes (plano_id, secao, dados) values ('p1', 'outra', '{}')")
    with pytest.raises(asyncpg.CheckViolationError):
        await con.execute("insert into plano_avaliacoes (plano_id, bloco, nota) values ('p1', 'sumario', 'Péssimo')")


async def test_apagar_o_plano_apaga_secoes_e_avaliacoes(con: Conexao) -> None:
    await con.execute("insert into planos (id, nome) values ('p1', 'a')")
    await con.execute("insert into plano_secoes (plano_id, secao, dados) values ('p1', 'capa', '{}')")
    await con.execute("insert into plano_avaliacoes (plano_id, bloco, nota) values ('p1', 'sumario', 'Bom')")
    await con.execute("delete from planos where id = 'p1'")
    contar = "select (select count(*) from plano_secoes) + (select count(*) from plano_avaliacoes)"
    assert await con.fetchval(contar) == 0


# isolamento.test.ts

A, B, C = "a" * 64, "b" * 64, "c" * 64
HASH = "0" * 64
CINCO_SCHEMAS = "('security', 'entities', 'idempotency', 'ledger', 'audit')"

APPEND_ONLY = [
    "ledger.transactions",
    "entities.entity_versions",
    "entities.entity_aliases",
    "audit.agent_action_log",
    "entities.documento_envios",
    "entities.pareceres",
    "entities.lista_versoes",
]


@dataclass(frozen=True)
class Mutavel:
    papel: str
    tabela: str
    coluna: str
    valor: str


MUTAVEIS = [
    Mutavel("app_agent_rw", "entities.entity_registry", "status", "archived"),
    Mutavel("app_agent_rw", "entities.dedup_candidates", "resolution_status", "dismissed"),
    Mutavel("app_agent_rw", "entities.jornadas", "pii_envelope", "\\x01"),
    Mutavel("app_agent_rw", "idempotency.keys", "state", "failed_retryable"),
    Mutavel("app_provisioning_rw", "security.accounts", "status", "suspended"),
]
COM_CONTA = [*APPEND_ONLY, *(m.tabela for m in MUTAVEIS), "ledger.outbox_events"]


def id_de(conta: str, n: int) -> str:
    return f"{conta[:8]}-0000-4000-8000-00000000000{n}"


def chave_de(n: int) -> str:
    return f"chave-de-teste-{n}"


def texto(valor: str | None) -> str:
    return f"'{valor}'" if valor else "null"


def inserir_entidade(conta: str, n: int, natural: str | None = None) -> str:
    return (
        "insert into entities.entity_registry"
        " (entity_id, account_hash, entity_type, natural_key_hash, canonical_fingerprint, payload_jsonb)"
        f" values ('{id_de(conta, n)}', '{conta}', 'plano', '{natural or str(n) * 64}', '{HASH}', '{{}}')"
    )


def inserir_chave(conta: str, n: int) -> str:
    return (
        "insert into idempotency.keys (account_hash, operation, idempotency_key, request_hash, state)"
        f" values ('{conta}', 'plano.criar', '{chave_de(n)}', '{HASH}', 'processing')"
    )


def inserir_versao(conta: str, entidade: str) -> str:
    return (
        "insert into entities.entity_versions (account_hash, entity_id, version, canonical_fingerprint, payload_jsonb,"
        f" status_at_version, created_by_actor) values ('{conta}', '{entidade}', 1, '{HASH}', '{{}}', 'active', 'teste')"
    )


def inserir_alias(conta: str, entidade: str, natural: str = HASH) -> str:
    return (
        "insert into entities.entity_aliases (account_hash, entity_type, alias_natural_key_hash, canonical_entity_id,"
        f" reason) values ('{conta}', 'plano', '{natural}', '{entidade}', 'teste')"
    )


def inserir_candidato(conta: str, primaria: str, secundaria: str) -> str:
    return (
        "insert into entities.dedup_candidates (account_hash, entity_type, primary_entity_id, secondary_entity_id,"
        f" match_score, match_rule) values ('{conta}', 'plano', '{primaria}', '{secundaria}', 0.5, 'teste')"
    )


def inserir_transacao(conta: str, n: int, entidade: str | None, substitui: str | None = None) -> str:
    return (
        "insert into ledger.transactions (tx_id, account_hash, operation, idempotency_key, request_hash, entity_id,"
        " supersedes_tx_id, correlation_id, actor_type, actor_id, status)"
        f" values ('{id_de(conta, n)}', '{conta}', 'plano.criar', '{chave_de(n)}', '{HASH}', {texto(entidade)},"
        f" {texto(substitui)}, gen_random_uuid(), 'system', 'teste', 'committed')"
    )


def inserir_evento(conta: str, tx: str) -> str:
    return (
        "insert into ledger.outbox_events (account_hash, tx_id, event_type, payload)"
        f" values ('{conta}', '{tx}', 'teste', '{{}}')"
    )


def inserir_auditoria(conta: str, tx: str) -> str:
    return (
        "insert into audit.agent_action_log (account_hash, tx_id, correlation_id, action_name, outcome)"
        f" values ('{conta}', '{tx}', gen_random_uuid(), 'plano.criar', 'executed')"
    )


def inserir_conta(conta: str) -> str:
    return f"insert into security.accounts (account_hash, external_subject_ref) values ('{conta}', 'ref-{conta}')"


def inserir_jornada(conta: str) -> str:
    return f"insert into entities.jornadas (account_hash, pii_envelope) values ('{conta}', '\\x00')"


def inserir_envio(conta: str, entidade: str) -> str:
    return (
        "insert into entities.documento_envios (id, account_hash, equipe_id, tipo, entity_id, versao, natural_key_hash,"
        f" enviado_por) values ('{id_de(conta, 1)}', '{conta}', gen_random_uuid(), 'plano', '{entidade}', 1,"
        f" '{HASH}', '{USUARIO}')"
    )


def inserir_parecer(conta: str, envio: str, resultado: str = "aceito", prazo: str | None = None) -> str:
    return (
        "insert into entities.pareceres (account_hash, envio_id, resultado, prazo, mentor_id, envelope)"
        f" values ('{conta}', '{envio}', '{resultado}', {texto(prazo)}, '{USUARIO}', '\\x00')"
    )


def inserir_lista(conta: str, numero: int, acao: str, equipe: str | None = None) -> str:
    return (
        "insert into entities.lista_versoes (account_hash, numero, equipe_id, autor_id, acao, envelope)"
        f" values ('{conta}', {numero}, '{equipe or USUARIO}', '{USUARIO}', '{acao}', '\\x00')"
    )


# Uma linha em cada tabela com account_hash, na ordem das chaves estrangeiras.
def inserir_tudo(conta: str) -> list[str]:
    return [
        inserir_conta(conta),
        inserir_jornada(conta),
        inserir_entidade(conta, 1),
        inserir_entidade(conta, 2),
        inserir_versao(conta, id_de(conta, 1)),
        inserir_alias(conta, id_de(conta, 1)),
        inserir_candidato(conta, id_de(conta, 1), id_de(conta, 2)),
        inserir_chave(conta, 1),
        inserir_transacao(conta, 1, id_de(conta, 1)),
        inserir_evento(conta, id_de(conta, 1)),
        inserir_auditoria(conta, id_de(conta, 1)),
        inserir_envio(conta, id_de(conta, 1)),
        inserir_parecer(conta, id_de(conta, 1)),
        inserir_lista(conta, 1, "envio"),
    ]


@pytest.fixture
async def dados(con: Conexao) -> Conexao:
    await inserir_usuario(con)
    for comando in [*inserir_tudo(A), *inserir_tudo(B)]:
        await con.execute(comando)
    return con


@asynccontextmanager
async def como(con: Conexao, papel: str, conta: str | None) -> AsyncIterator[None]:
    async with con.transaction():
        await con.execute(f'set local role "{papel}"')
        if conta:
            await con.execute("select set_config('app.account_hash', $1, true)", conta)
        yield


async def sqlstate(operacao: Awaitable[object]) -> str:
    try:
        await operacao
    except asyncpg.PostgresError as erro:
        return str(erro.sqlstate)
    return "ok"


async def tentar(con: Conexao, papel: str, conta: str | None, *comandos: str) -> str:
    async def rodar() -> None:
        async with como(con, papel, conta):
            for comando in comandos:
                await con.execute(comando)

    return await sqlstate(rodar())


async def contas(con: Conexao, tabela: str) -> list[str]:
    return [linha[0] for linha in await con.fetch(f"select distinct account_hash from {tabela} order by 1")]


# Sem WHERE nem RETURNING e com valor constante: ler uma coluna aplicaria também a política de SELECT e esconderia
# uma de UPDATE aberta.
def atualizar_tudo(m: Mutavel) -> str:
    return f"update {m.tabela} set {m.coluna} = '{m.valor}'"


async def valores(con: Conexao, m: Mutavel) -> dict[str, str]:
    linhas = await con.fetch(
        f"select account_hash, string_agg(distinct {m.coluna}::text, ',') from {m.tabela} group by 1"
    )
    return {linha[0]: linha[1] for linha in linhas}


# column_privileges repete os privilégios da tabela inteira: só entram os concedidos por coluna.
async def concessoes(con: Conexao, papel: str) -> list[str]:
    linhas = await con.fetch(
        """
        select table_schema || '.' || table_name || ':' || privilege_type
        from information_schema.role_table_grants where grantee = $1
        union all
        select table_schema || '.' || table_name || ':' || privilege_type
          || '(' || string_agg(column_name, ',' order by column_name) || ')'
        from information_schema.column_privileges c where grantee = $1 and not exists (
          select from information_schema.role_table_grants t
          where (t.grantee, t.table_schema, t.table_name, t.privilege_type)
              = (c.grantee, c.table_schema, c.table_name, c.privilege_type))
        group by table_schema, table_name, privilege_type
        """,
        papel,
    )
    return sorted(linha[0] for linha in linhas)


async def test_sem_app_account_hash_app_agent_rw_le_zero_linhas_e_nao_escreve(dados: Conexao) -> None:
    for tabela in COM_CONTA:
        async with como(dados, "app_agent_rw", None):
            assert await contas(dados, tabela) == [], tabela
    for comando in inserir_tudo(A):
        assert await tentar(dados, "app_agent_rw", None, comando) == "42501"
    for m in MUTAVEIS:
        antes = await valores(dados, m)
        assert await tentar(dados, m.papel, None, atualizar_tudo(m)) == "ok"
        assert await valores(dados, m) == antes, m.tabela


async def test_com_o_hash_de_a_nao_le_nao_atualiza_e_nao_insere_em_nome_de_b(dados: Conexao) -> None:
    for tabela in COM_CONTA:
        async with como(dados, "app_agent_rw", A):
            assert await contas(dados, tabela) == [A], tabela
    for comando in inserir_tudo(B):
        assert await tentar(dados, "app_agent_rw", A, comando) == "42501"
    for m in MUTAVEIS:
        antes = await valores(dados, m)
        assert await tentar(dados, m.papel, A, atualizar_tudo(m)) == "ok"
        assert await valores(dados, m) == {A: m.valor, B: antes[B]}, m.tabela


async def test_com_o_hash_de_a_nada_referencia_entidade_ou_tx_de_b(dados: Conexao) -> None:
    async def com_chave(comando: str) -> str:
        return await tentar(dados, "app_agent_rw", A, inserir_chave(A, 2), comando)

    assert await com_chave(inserir_transacao(A, 2, id_de(B, 1))) == "23503"
    assert await com_chave(inserir_transacao(A, 2, None, id_de(B, 1))) == "23503"
    comandos = {
        "versao": inserir_versao(A, id_de(B, 1)),
        "evento": inserir_evento(A, id_de(B, 1)),
        "auditoria": inserir_auditoria(A, id_de(B, 1)),
        "alias": inserir_alias(A, id_de(B, 1), "9" * 64),
        "candidato_primario": inserir_candidato(A, id_de(B, 1), id_de(A, 1)),
        "candidato_secundario": inserir_candidato(A, id_de(A, 1), id_de(B, 1)),
        "envio": inserir_envio(A, id_de(B, 1)).replace(id_de(A, 1), id_de(A, 2)),
        "parecer": inserir_parecer(A, id_de(B, 1)),
        "substituta": f"update entities.entity_registry set superseded_by_entity_id = '{id_de(B, 1)}'"
        f" where entity_id = '{id_de(A, 1)}'",
    }
    for nome, comando in comandos.items():
        assert await tentar(dados, "app_agent_rw", A, comando) == "23503", nome
    assert await com_chave(inserir_transacao(A, 2, id_de(A, 1), id_de(A, 1))) == "ok"


REGISTRO = (
    "entities.entity_registry:UPDATE(canonical_fingerprint,current_version,payload_jsonb,pii_envelope,"
    "status,superseded_by_entity_id,tombstone_reason,updated_at)"
)
CHAVES = (
    "idempotency.keys:UPDATE(attempt_count,last_error_code,locked_until,response_body,response_status,"
    "state,tx_id,updated_at)"
)


async def test_app_agent_rw_insere_na_propria_conta_le_a_impressao_e_tem_so_os_privilegios_da_politica(
    dados: Conexao,
) -> None:
    conta, *demais = inserir_tudo(C)
    await dados.execute(conta)
    await dados.execute("delete from security.chave_mestra")
    await dados.execute("insert into security.chave_mestra (impressao) values ($1)", HASH)
    assert await tentar(dados, "app_agent_rw", C, *demais) == "ok"
    for tabela in COM_CONTA:
        async with como(dados, "app_agent_rw", C):
            assert await contas(dados, tabela) == [C], tabela
    async with como(dados, "app_agent_rw", C):
        assert len(await dados.fetch("select * from security.chave_mestra")) == 1
    assert await concessoes(dados, "app_agent_rw") == sorted(
        [
            *(f"{t}:SELECT" for t in COM_CONTA),
            *(f"{t}:INSERT" for t in COM_CONTA if t != "security.accounts"),
            "security.chave_mestra:SELECT",
            "public.equipe_guardados:SELECT",
            "public.equipe_passagens:SELECT",
            "public.equipe_pessoas:SELECT(equipe_id,id,saida_em,usuario_id)",
            "entities.dedup_candidates:UPDATE(resolution_status,resolved_at,resolved_by)",
            "entities.jornadas:UPDATE(pii_envelope)",
            REGISTRO,
            CHAVES,
        ]
    )


async def test_app_agent_rw_grava_na_propria_conta_e_os_gatilhos_cuidam_de_updated_at(dados: Conexao) -> None:
    envelope = bytes([0, 1, 255])
    onde = f"where entity_id = '{id_de(A, 3)}'"
    async with como(dados, "app_agent_rw", A):
        await dados.execute(
            "insert into entities.entity_registry (entity_id, account_hash, entity_type, natural_key_hash,"
            " canonical_fingerprint, payload_jsonb, pii_envelope) values ($1, $2, 'plano', $3, $4, '{}', $5)",
            id_de(A, 3),
            A,
            "3" * 64,
            HASH,
            envelope,
        )
        await dados.execute(inserir_versao(A, id_de(A, 3)))
        await dados.execute(f"update entities.entity_registry set current_version = 2, updated_at = 'epoch' {onde}")
        await dados.execute("update idempotency.keys set state = 'failed_retryable', updated_at = 'epoch'")
    async with como(dados, "app_agent_rw", A):
        entidade = await dados.fetchrow(f"select * from entities.entity_registry {onde}")
        chave = await dados.fetchrow("select * from idempotency.keys")
    assert entidade and chave
    assert (entidade["pii_envelope"], entidade["current_version"]) == (envelope, 2)
    assert entidade["updated_at"].year > 2000 and chave["updated_at"].year > 2000


async def test_update_e_delete_falham_com_42501_nas_tabelas_append_only(dados: Conexao) -> None:
    for tabela in APPEND_ONLY:
        for comando in (f"update {tabela} set account_hash = account_hash", f"delete from {tabela}"):
            assert await tentar(dados, "app_agent_rw", A, comando) == "42501", tabela


async def test_ate_o_superusuario_recebe_42501_ao_alterar_uma_tabela_append_only(dados: Conexao) -> None:
    for tabela in APPEND_ONLY:
        for comando in (f"update {tabela} set account_hash = account_hash", f"delete from {tabela}"):
            assert await sqlstate(dados.execute(comando)) == "42501", tabela


async def test_app_agent_rw_nao_tem_delete_nem_truncate_nos_cinco_schemas(dados: Conexao) -> None:
    tabelas = await dados.fetch(
        "select c.oid::regclass::text as nome, has_table_privilege('app_agent_rw', c.oid, 'DELETE, TRUNCATE') as apaga"
        f" from pg_class c where c.relkind = 'r' and c.relnamespace::regnamespace::text in {CINCO_SCHEMAS}"
    )
    assert len(tabelas) == len(COM_CONTA) + 1
    assert [t["nome"] for t in tabelas if t["apaga"]] == []


async def test_parecer_de_ajustes_exige_prazo_e_o_aceite_nao_o_guarda(dados: Conexao) -> None:
    for resultado, prazo, esperado in (
        ("ajustes", None, "23514"),
        ("ajustes", "2027-01-15", "ok"),
        ("aceito", "2027-01-15", "23514"),
        ("outro", None, "23514"),
    ):
        comando = inserir_parecer(A, id_de(A, 1), resultado, prazo)
        assert await tentar(dados, "app_agent_rw", A, comando) == esperado, (resultado, prazo)


async def test_todas_as_tabelas_com_account_hash_tem_rls_ativa_e_forcada(dados: Conexao) -> None:
    tabelas = await dados.fetch(
        "select c.oid::regclass::text as nome, c.relrowsecurity and c.relforcerowsecurity as protegida"
        " from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'account_hash'"
        " where c.relkind = 'r'"
    )
    assert sorted(t["nome"] for t in tabelas) == sorted(COM_CONTA)
    assert [t["nome"] for t in tabelas if not t["protegida"]] == []


async def test_duas_entidades_ativas_com_a_mesma_chave_natural_falham_e_superseded_libera(dados: Conexao) -> None:
    repetida = inserir_entidade(A, 3, "1" * 64)
    assert await tentar(dados, "app_agent_rw", A, repetida) == "23505"
    substituir = (
        f"update entities.entity_registry set status = 'superseded', superseded_by_entity_id = '{id_de(A, 2)}'"
        f" where entity_id = '{id_de(A, 1)}'"
    )
    assert await tentar(dados, "app_agent_rw", A, substituir) == "ok"
    assert await tentar(dados, "app_agent_rw", A, repetida) == "ok"


async def test_campos_imutaveis_falham_com_42501_e_tombstoned_nao_muda_de_estado(dados: Conexao) -> None:
    def mudar(mudanca: str) -> str:
        return f"update entities.entity_registry set {mudanca} where entity_id = '{id_de(A, 1)}'"

    imutaveis = [
        f"account_hash = '{B}'",
        "entity_id = gen_random_uuid()",
        "entity_type = 'outro'",
        f"natural_key_hash = '{HASH}'",
        "created_at = 'epoch'",
    ]
    for mudanca in imutaveis:
        assert await sqlstate(dados.execute(mudar(mudanca))) == "42501"
        assert await tentar(dados, "app_agent_rw", A, mudar(mudanca)) == "42501"
    assert await tentar(dados, "app_agent_rw", A, mudar("status = 'tombstoned'")) == "ok"
    for estado in ("archived", "superseded", "active"):
        assert await tentar(dados, "app_agent_rw", A, mudar(f"status = '{estado}'")) == "22023", estado


async def test_depois_do_commit_a_mesma_conexao_sem_set_config_le_zero_linhas(dados: Conexao) -> None:
    async with como(dados, "app_agent_rw", A):
        assert await contas(dados, "ledger.transactions") == [A]
    async with como(dados, "app_agent_rw", None):
        assert await contas(dados, "ledger.transactions") == []


async def test_app_provisioning_rw_so_cria_e_atualiza_a_conta_do_contexto(dados: Conexao) -> None:
    papel = "app_provisioning_rw"
    assert await tentar(dados, papel, None, inserir_conta(C)) == "42501"
    assert await tentar(dados, papel, A, inserir_conta(C)) == "42501"
    assert await tentar(dados, papel, C, inserir_conta(C)) == "ok"
    async with como(dados, papel, C):
        assert await contas(dados, "security.accounts") == [C]
        await dados.execute("update security.accounts set status = 'suspended', updated_at = 'epoch'")
    async with como(dados, papel, C):
        criada = await dados.fetchrow("select * from security.accounts")
    assert criada and criada["status"] == "suspended" and criada["updated_at"].year > 2000
    assert await tentar(dados, papel, C, "update security.accounts set external_subject_ref = 'x'") == "42501"
    assert await concessoes(dados, papel) == [
        "security.accounts:INSERT",
        "security.accounts:SELECT",
        "security.accounts:UPDATE(kms_key_ref,status,updated_at)",
    ]


async def test_app_outbox_worker_so_alcanca_outbox_events(dados: Conexao) -> None:
    papel = "app_outbox_worker"
    async with como(dados, papel, None):
        assert await contas(dados, "ledger.outbox_events") == [A, B]
    assert await tentar(dados, papel, None, "update ledger.outbox_events set status = 'published'") == "ok"
    assert await tentar(dados, papel, None, "update ledger.outbox_events set payload = '{}'") == "42501"
    for tabela in COM_CONTA:
        if tabela != "ledger.outbox_events":
            assert await tentar(dados, papel, None, f"select account_hash from {tabela}") == "42501", tabela
    assert await concessoes(dados, papel) == [
        "ledger.outbox_events:SELECT",
        "ledger.outbox_events:UPDATE(attempts,last_error,next_retry_at,published_at,status)",
    ]


async def test_criarce_app_nao_e_superusuario_nao_ignora_rls_e_nao_le_planos(dados: Conexao) -> None:
    papel = await dados.fetchrow(
        "select rolcanlogin, rolsuper, rolbypassrls, rolinherit, rolcreatedb, rolcreaterole, rolreplication"
        " from pg_roles where rolname = 'criarce_app'"
    )
    assert papel and dict(papel) == {
        "rolcanlogin": True,
        "rolsuper": False,
        "rolbypassrls": False,
        "rolinherit": False,
        "rolcreatedb": False,
        "rolcreaterole": False,
        "rolreplication": False,
    }
    for tabela in ["planos", "plano_secoes", "plano_avaliacoes", "plano_alteracoes", *COM_CONTA]:
        assert await tentar(dados, "criarce_app", A, f"select 1 from {tabela}") == "42501", tabela
    assert await concessoes(dados, "criarce_app") == [
        *(f"public.codigos_login:{p}" for p in ("DELETE", "INSERT", "SELECT", "UPDATE")),
        *(f"public.consentimentos_ia:{p}" for p in ("INSERT", "SELECT", "UPDATE")),
        *(f"public.convites:{p}" for p in ("INSERT", "SELECT", "UPDATE")),
        *(f"public.equipe_guardados:{p}" for p in ("INSERT", "SELECT")),
        *(
            f"public.{t}:{p}"
            for t in ("equipe_passagens", "equipe_pessoas", "equipes")
            for p in ("INSERT", "SELECT", "UPDATE")
        ),
        *(f"public.fase_conclusoes:{p}" for p in ("INSERT", "SELECT", "UPDATE(desfeita_em,desfeita_por)")),
        *(
            f"public.{t}:{p}"
            for t in ("oauth_accounts", "senhas_login", "sessoes")
            for p in ("INSERT", "SELECT", "UPDATE")
        ),
        "public.startups_portfolio:SELECT",
        *(f"public.sugestoes_ia:{p}" for p in ("INSERT", "SELECT")),
        *(f"public.users:{p}" for p in ("INSERT", "SELECT", "UPDATE")),
        *(f"public.vinculos:{p}" for p in ("INSERT", "SELECT", "UPDATE(encerrado_em,encerrado_por)")),
        "security.chave_mestra:SELECT",
    ]
    membros = await dados.fetch(
        "select r.rolname, pg_has_role('criarce_app', r.oid, 'SET'), pg_has_role('criarce_app', r.oid, 'USAGE')"
        " from pg_auth_members m join pg_roles r on r.oid = m.roleid"
        " where m.member = 'criarce_app'::regrole order by 1"
    )
    papeis = ("app_agent_rw", "app_mentor_ro", "app_outbox_worker", "app_provisioning_rw")
    assert [tuple(m) for m in membros] == [(papel, True, False) for papel in papeis]


async def test_app_mentor_ro_so_consulta_as_colunas_da_avaliacao(dados: Conexao) -> None:
    papel = "app_mentor_ro"
    atributos = await dados.fetchrow(
        "select rolcanlogin, rolsuper, rolbypassrls, rolinherit from pg_roles where rolname = $1", papel
    )
    assert atributos and not any(atributos)
    assert await concessoes(dados, papel) == [
        "entities.documento_envios:SELECT",
        "entities.entity_versions:SELECT",
        "entities.lista_versoes:SELECT",
        "entities.pareceres:SELECT",
        "public.vinculos:SELECT(encerrado_em,equipe_id,mentor_id)",
    ]
    # A conta sem o mentor não basta.
    async with como(dados, papel, A):
        for tabela in (
            "entities.documento_envios",
            "entities.entity_versions",
            "entities.pareceres",
            "entities.lista_versoes",
        ):
            assert await contas(dados, tabela) == [], tabela
    for comando in (
        "select 1 from entities.entity_registry",
        "select 1 from security.accounts",
        "select criado_por from vinculos",
        "update entities.pareceres set prazo = null",
        "delete from entities.documento_envios",
        inserir_versao(A, id_de(A, 1)),
    ):
        assert await tentar(dados, papel, A, comando) == "42501", comando


EQUIPE, OUTRA_EQUIPE = "00000000-0000-4000-8000-0000000000e1", "00000000-0000-4000-8000-0000000000e2"
PESSOA = f"insert into equipe_pessoas (equipe_id, usuario_id, papel) values ('{EQUIPE}', $1, $2) returning id"


@pytest.fixture
async def equipes(dados: Conexao) -> list[str]:
    for id_ in (EQUIPE, OUTRA_EQUIPE):
        await dados.execute(f"insert into equipes (id, nome_envelope) values ('{id_}', '\\x00')")
    linhas = await dados.fetch(
        "insert into users (email) select n || '@exemplo.com' from generate_series(1, 3) n returning id"
    )
    return [linha[0] for linha in linhas]


async def test_da_lista_a_startup_le_so_os_envios_e_o_mentor_com_vinculo_le_tudo(
    dados: Conexao, equipes: list[str]
) -> None:
    helena, igor, rafael = equipes
    await dados.execute(
        f"insert into vinculos (mentor_id, equipe_id, criado_por) values ('{helena}', '{EQUIPE}', '{rafael}')"
    )
    # O papel que inclui o rascunho não o lê de volta: `RETURNING` pede a política de leitura.
    rascunho = inserir_lista(A, 3, "itens", EQUIPE)
    assert await tentar(dados, "app_agent_rw", A, f"{rascunho} returning numero") == "42501"
    for comando in (inserir_lista(A, 2, "envio", EQUIPE), rascunho, inserir_lista(A, 4, "precos", OUTRA_EQUIPE)):
        assert await tentar(dados, "app_agent_rw", A, comando) == "ok"
    assert await tentar(dados, "app_agent_rw", A, inserir_lista(B, 2, "envio")) == "42501"
    assert await tentar(dados, "app_agent_rw", A, inserir_lista(A, 3, "envio")) == "23505"
    assert await tentar(dados, "app_agent_rw", A, inserir_lista(A, 5, "outra")) == "23514"

    async def numeros(papel: str, conta: str, mentor: str = "") -> list[int]:
        async with como(dados, papel, conta):
            await dados.execute("select set_config('app.mentor_id', $1, true)", mentor)
            return [linha[0] for linha in await dados.fetch("select numero from entities.lista_versoes order by 1")]

    assert await numeros("app_agent_rw", A) == [1, 2]
    assert await numeros("app_mentor_ro", A, str(helena)) == [2, 3]
    assert await numeros("app_mentor_ro", A, str(igor)) == []
    assert await numeros("app_mentor_ro", B, str(helena)) == []
    await dados.execute("update vinculos set encerrado_em = now()")
    assert await numeros("app_mentor_ro", A, str(helena)) == []


async def test_app_agent_rw_le_so_os_identificadores_da_participacao(dados: Conexao, equipes: list[str]) -> None:
    await dados.fetchval(PESSOA, equipes[0], "representante")
    async with como(dados, "app_agent_rw", A):
        (linha,) = await dados.fetch("select usuario_id, equipe_id, saida_em from equipe_pessoas")
    assert (linha["usuario_id"], str(linha["equipe_id"]), linha["saida_em"]) == (equipes[0], EQUIPE, None)
    for consulta in (
        "select papel from equipe_pessoas",
        "select perfil_envelope from equipe_pessoas",
        "select entrada_em from equipe_pessoas",
        "select nome_envelope from equipes",
        "select 1 from convites",
        "update equipe_pessoas set saida_em = now()",
        "insert into equipe_passagens select gen_random_uuid(), gen_random_uuid(), gen_random_uuid()",
    ):
        assert await tentar(dados, "app_agent_rw", A, consulta) == "42501", consulta
    for tabela in ("equipes", "equipe_pessoas", "equipe_passagens"):
        assert await tentar(dados, "criarce_app", None, f"delete from {tabela}") == "42501", tabela


async def test_uma_participacao_ativa_por_pessoa_e_uma_representante_por_equipe(
    dados: Conexao, equipes: list[str]
) -> None:
    ana, bia, caio = equipes
    assert await sqlstate(dados.fetchval(PESSOA, ana, "dona")) == "23514"
    assert await sqlstate(dados.fetchval(PESSOA, ana, "representante")) == "ok"
    assert await sqlstate(dados.fetchval(PESSOA, bia, "representante")) == "23505"
    assert await sqlstate(dados.fetchval(PESSOA, bia, "integrante")) == "ok"
    assert await sqlstate(dados.fetchval(PESSOA, caio, "integrante")) == "ok"
    assert await sqlstate(dados.fetchval(PESSOA.replace(EQUIPE, OUTRA_EQUIPE), bia, "integrante")) == "23505"
    # Encerrada, a participação fica no histórico e libera a pessoa e a representação.
    await dados.execute("update equipe_pessoas set saida_em = now()")
    assert await sqlstate(dados.fetchval(PESSOA, ana, "integrante")) == "ok"
    assert await sqlstate(dados.fetchval(PESSOA, bia, "representante")) == "ok"


async def test_duas_equipes_e_equipe_e_pessoa_nao_se_leem_nem_com_consulta_direta(
    con: Conexao, pool: Pool, chaves: Chaves
) -> None:
    ana, bia = (Acesso(uuid.UUID(int=n), f"{n}" * 64) for n in (1, 2))
    await RepositorioPlanos(pool, chaves, ana).criar("Só da Ana")
    contas = [await abrir_conta_pessoal(pool, chaves, ana)]
    for pessoa in (ana, bia):
        await formar_equipe(con, pool, chaves, pessoa.usuario_id)
        await RepositorioPlanos(pool, chaves, pessoa).criar("Da equipe")
        contas.append(await abrir_conta(pool, chaves, pessoa))
    assert len({conta.account_hash for conta in contas}) == len({conta.dek for conta in contas}) == 3
    # Sem filtro de conta: só a política do banco separa as linhas.
    for conta in contas:
        async with com_conta(pool, conta.account_hash) as tx:
            for tabela in (
                "security.accounts",
                "entities.entity_registry",
                "entities.entity_versions",
                "ledger.transactions",
                "idempotency.keys",
            ):
                vistas = await tx.fetch(f"select account_hash from {tabela}")
                assert [linha[0] for linha in vistas] == [conta.account_hash], tabela
            jornadas = [linha[0] for linha in await tx.fetch("select account_hash from entities.jornadas")]
            assert jornadas == ([conta.account_hash] if conta.equipe_id else [])


async def test_o_app_registra_a_passagem_e_cada_copia_tem_uma_origem(dados: Conexao, equipes: list[str]) -> None:
    participacao = await dados.fetchval(PESSOA, equipes[0], "representante")
    passar = f"insert into equipe_passagens values ('{participacao}', '{id_de(A, 1)}', '{id_de(B, 1)}')"
    assert await tentar(dados, "criarce_app", None, passar) == "ok"
    assert await tentar(dados, "criarce_app", None, passar) == "23505"
    assert await tentar(dados, "criarce_app", None, passar.replace(id_de(B, 1), id_de(C, 1))) == "23503"


async def test_o_app_registra_o_documento_guardado_e_nada_o_apaga(dados: Conexao, equipes: list[str]) -> None:
    participacao = await dados.fetchval(PESSOA, equipes[0], "representante")
    guardar = f"insert into equipe_guardados values ('{participacao}', '{id_de(A, 1)}')"
    assert await tentar(dados, "criarce_app", None, guardar) == "ok"
    assert await tentar(dados, "criarce_app", None, guardar) == "23505"
    assert await tentar(dados, "criarce_app", None, guardar.replace(id_de(A, 1), str(uuid.uuid4()))) == "23503"
    for comando in ("delete from equipe_guardados", "update equipe_guardados set entity_id = entity_id"):
        assert await tentar(dados, "criarce_app", None, comando) == "42501"
    assert await tentar(dados, "app_agent_rw", A, "select * from equipe_guardados") == "ok"
    for papel, comando in (("app_agent_rw", guardar), ("app_mentor_ro", "select * from equipe_guardados")):
        assert await tentar(dados, papel, A, comando) == "42501"


async def test_convite_de_equipe_exige_a_equipe_e_ha_um_aberto_por_endereco_tipo_e_equipe(
    dados: Conexao, equipes: list[str]
) -> None:
    async def convidar(tipo: str, equipe: str | None) -> str:
        return await sqlstate(
            dados.execute(
                "insert into convites (email, tipo, equipe_id, token_hash, criado_por, expira_em)"
                " values ('helena@exemplo.com', $1, $2, gen_random_uuid()::text, $3, now())",
                tipo,
                equipe,
                equipes[0],
            )
        )

    assert [await convidar("mentor", EQUIPE), await convidar("equipe", None)] == ["23514"] * 2
    for tipo, equipe in (("mentor", None), ("equipe", EQUIPE), ("equipe", OUTRA_EQUIPE)):
        assert [await convidar(tipo, equipe), await convidar(tipo, equipe)] == ["ok", "23505"], (tipo, equipe)


async def test_um_vinculo_ativo_por_equipe_e_nenhuma_linha_se_apaga_nem_troca_de_mentor(
    dados: Conexao, equipes: list[str]
) -> None:
    helena, igor, rafael = equipes
    vincular = f"insert into vinculos (mentor_id, equipe_id, criado_por) values ('{helena}', '{EQUIPE}', '{rafael}')"
    outro = vincular.replace(str(helena), str(igor))
    assert await sqlstate(dados.execute(vincular)) == "ok"
    # O mesmo par e outro mentor; em outra equipe, o mentor pode ter mais um.
    assert [await sqlstate(dados.execute(c)) for c in (vincular, outro)] == ["23505"] * 2
    assert await sqlstate(dados.execute(vincular.replace(EQUIPE, OUTRA_EQUIPE))) == "ok"
    for comando in (
        "delete from vinculos",
        f"update vinculos set mentor_id = '{igor}'",
        f"update vinculos set equipe_id = '{OUTRA_EQUIPE}'",
    ):
        assert await tentar(dados, "criarce_app", None, comando) == "42501", comando
    for papel in ("app_agent_rw", "app_provisioning_rw", "app_outbox_worker"):
        assert await tentar(dados, papel, A, "select 1 from vinculos") == "42501", papel
    for tabela in (f"equipes where id = '{EQUIPE}'", f"users where id = '{helena}'"):
        assert await sqlstate(dados.execute(f"delete from {tabela}")) == "23503", tabela
    await dados.execute("update vinculos set encerrado_em = now()")
    # Encerrado, não reabre nem muda de data ou de autor.
    for mudanca in ("encerrado_em = null", "encerrado_em = now()", f"encerrado_por = '{rafael}'"):
        assert await tentar(dados, "criarce_app", None, f"update vinculos set {mudanca}") == "42501", mudanca
    assert await sqlstate(dados.execute(outro)) == "ok"


async def test_uma_conclusao_ativa_por_fase_e_nenhuma_linha_se_apaga_nem_muda(
    dados: Conexao, equipes: list[str]
) -> None:
    rafael = equipes[2]

    def concluir(fase: int, equipe: str = EQUIPE) -> str:
        return f"insert into fase_conclusoes (equipe_id, fase, concluida_por) values ('{equipe}', {fase}, '{rafael}')"

    esperados = {0: "23514", 1: "ok", 2: "23514", 5: "23514", 11: "ok", 12: "23514"}
    assert {fase: await sqlstate(dados.execute(concluir(fase))) for fase in esperados} == esperados
    assert await sqlstate(dados.execute(concluir(1))) == "23505"
    assert await sqlstate(dados.execute(concluir(1, OUTRA_EQUIPE))) == "ok"
    for comando in ("delete from fase_conclusoes", "update fase_conclusoes set fase = 3"):
        assert await tentar(dados, "criarce_app", None, comando) == "42501", comando
    for papel in ("app_agent_rw", "app_mentor_ro", "app_provisioning_rw", "app_outbox_worker"):
        assert await tentar(dados, papel, A, "select 1 from fase_conclusoes") == "42501", papel
    await dados.execute("update fase_conclusoes set desfeita_em = now()")
    for mudanca in ("desfeita_em = null", "desfeita_em = now()", f"desfeita_por = '{rafael}'"):
        assert await tentar(dados, "criarce_app", None, f"update fase_conclusoes set {mudanca}") == "42501", mudanca
    assert await sqlstate(dados.execute(concluir(1))) == "ok"


async def test_security_chave_mestra_aceita_uma_unica_impressao_em_64_hex(con: Conexao) -> None:
    await con.execute("delete from security.chave_mestra")

    async def guardar(impressao: str) -> str:
        return await sqlstate(con.execute("insert into security.chave_mestra (impressao) values ($1)", impressao))

    assert [await guardar("curta"), await guardar(HASH), await guardar(HASH)] == ["23514", "ok", "23505"]
