// @vitest-environment node
import { drizzle } from "drizzle-orm/postgres-js"
import { sql, type SQL } from "drizzle-orm"
import postgres from "postgres"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "../cliente"
import * as schema from "../schema"
import { criarDbTeste, linhas } from "../teste"

const A = "a".repeat(64)
const B = "b".repeat(64)
const HASH = "0".repeat(64)
const CINCO_SCHEMAS = sql`('security', 'entities', 'idempotency', 'ledger', 'audit')`

const APPEND_ONLY = ["ledger.transactions", "entities.entity_versions", "entities.entity_aliases", "audit.agent_action_log"]
const MUTAVEIS = [
  { papel: "app_agent_rw", tabela: "entities.entity_registry", coluna: "status", valor: "archived" },
  { papel: "app_agent_rw", tabela: "entities.dedup_candidates", coluna: "resolution_status", valor: "dismissed" },
  { papel: "app_agent_rw", tabela: "idempotency.keys", coluna: "state", valor: "failed_retryable" },
  { papel: "app_provisioning_rw", tabela: "security.accounts", coluna: "status", valor: "suspended" },
]
const COM_CONTA = [...APPEND_ONLY, ...MUTAVEIS.map((m) => m.tabela), "ledger.outbox_events"]

const idDe = (conta: string, n: number) => `${conta.slice(0, 8)}-0000-4000-8000-00000000000${n}`
const chaveDe = (n: number) => `chave-de-teste-${n}`

const inserirEntidade = (conta: string, n: number, natural = String(n).repeat(64)) => sql`
  insert into entities.entity_registry (entity_id, account_hash, entity_type, natural_key_hash, canonical_fingerprint, payload_jsonb)
  values (${idDe(conta, n)}, ${conta}, 'plano', ${natural}, ${HASH}, '{}')`

const inserirChave = (conta: string, n: number) => sql`
  insert into idempotency.keys (account_hash, operation, idempotency_key, request_hash, state)
  values (${conta}, 'plano.criar', ${chaveDe(n)}, ${HASH}, 'processing')`

const inserirVersao = (conta: string, entidade: string) => sql`
  insert into entities.entity_versions (account_hash, entity_id, version, canonical_fingerprint, payload_jsonb, status_at_version, created_by_actor)
  values (${conta}, ${entidade}, 1, ${HASH}, '{}', 'active', 'teste')`

const inserirAlias = (conta: string, entidade: string, natural = HASH) => sql`
  insert into entities.entity_aliases (account_hash, entity_type, alias_natural_key_hash, canonical_entity_id, reason)
  values (${conta}, 'plano', ${natural}, ${entidade}, 'teste')`

const inserirCandidato = (conta: string, primaria: string, secundaria: string) => sql`
  insert into entities.dedup_candidates (account_hash, entity_type, primary_entity_id, secondary_entity_id, match_score, match_rule)
  values (${conta}, 'plano', ${primaria}, ${secundaria}, 0.5, 'teste')`

const inserirTransacao = (conta: string, n: number, entidade: string | null, substitui: string | null = null) => sql`
  insert into ledger.transactions (tx_id, account_hash, operation, idempotency_key, request_hash, entity_id, supersedes_tx_id, correlation_id, actor_type, actor_id, status)
  values (${idDe(conta, n)}, ${conta}, 'plano.criar', ${chaveDe(n)}, ${HASH}, ${entidade}, ${substitui}, gen_random_uuid(), 'system', 'teste', 'committed')`

const inserirEvento = (conta: string, tx: string) => sql`
  insert into ledger.outbox_events (account_hash, tx_id, event_type, payload) values (${conta}, ${tx}, 'teste', '{}')`

const inserirAuditoria = (conta: string, tx: string) => sql`
  insert into audit.agent_action_log (account_hash, tx_id, correlation_id, action_name, outcome)
  values (${conta}, ${tx}, gen_random_uuid(), 'plano.criar', 'executed')`

const inserirConta = (conta: string) =>
  sql`insert into security.accounts (account_hash, external_subject_ref) values (${conta}, ${`ref-${conta}`})`

// Uma linha em cada tabela com account_hash, na ordem das chaves estrangeiras.
const inserirTudo = (conta: string): SQL[] => [
  inserirConta(conta),
  inserirEntidade(conta, 1),
  inserirEntidade(conta, 2),
  inserirVersao(conta, idDe(conta, 1)),
  inserirAlias(conta, idDe(conta, 1)),
  inserirCandidato(conta, idDe(conta, 1), idDe(conta, 2)),
  inserirChave(conta, 1),
  inserirTransacao(conta, 1, idDe(conta, 1)),
  inserirEvento(conta, idDe(conta, 1)),
  inserirAuditoria(conta, idDe(conta, 1)),
]

const sqlstate = (operacao: Promise<unknown>) =>
  operacao.then(() => "ok", (erro: { cause?: { code?: string } }) => erro.cause?.code)

const contas = async (db: Db, tabela: string) =>
  (await linhas<{ conta: string }>(db, sql`select distinct account_hash as conta from ${sql.raw(tabela)} order by 1`)).map((l) => l.conta)

function como<T>(db: Db, papel: string, conta: string | null, tarefa: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local role ${sql.identifier(papel)}`)
    if (conta) await tx.execute(sql`select set_config('app.account_hash', ${conta}, true)`)
    return tarefa(tx)
  })
}

describe("isolamento por conta", () => {
  let db: Db
  const agente = <T>(conta: string | null, tarefa: (tx: Db) => Promise<T>) => como(db, "app_agent_rw", conta, tarefa)

  beforeEach(async () => {
    db = await criarDbTeste()
    for (const comando of [...inserirTudo(A), ...inserirTudo(B)]) await db.execute(comando)
  })

  it("sem app.account_hash, app_agent_rw lê zero linhas e não escreve", async () => {
    for (const tabela of COM_CONTA) expect(await agente(null, (tx) => contas(tx, tabela)), tabela).toEqual([])
    for (const comando of inserirTudo(A)) expect(await sqlstate(agente(null, (tx) => tx.execute(comando)))).toBe("42501")
    for (const m of MUTAVEIS) {
      const antes = await valores(db, m)
      await como(db, m.papel, null, (tx) => atualizarTudo(tx, m))
      expect(await valores(db, m), m.tabela).toEqual(antes)
    }
  })

  it("com o hash de A, não lê, não atualiza e não insere em nome de B", async () => {
    for (const tabela of COM_CONTA) expect(await agente(A, (tx) => contas(tx, tabela)), tabela).toEqual([A])
    for (const comando of inserirTudo(B)) expect(await sqlstate(agente(A, (tx) => tx.execute(comando)))).toBe("42501")
    for (const m of MUTAVEIS) {
      const antes = await valores(db, m)
      await como(db, m.papel, A, (tx) => atualizarTudo(tx, m))
      expect(await valores(db, m), m.tabela).toEqual({ [A]: m.valor, [B]: antes[B] })
    }
  })

  it("com o hash de A, nada referencia entidade ou tx de B", async () => {
    const comChave = (comando: SQL) => agente(A, async (tx) => {
      await tx.execute(inserirChave(A, 2))
      await tx.execute(comando)
    })
    expect(await sqlstate(comChave(inserirTransacao(A, 2, idDe(B, 1))))).toBe("23503")
    expect(await sqlstate(comChave(inserirTransacao(A, 2, null, idDe(B, 1))))).toBe("23503")
    expect(await sqlstate(agente(A, (tx) => tx.execute(inserirVersao(A, idDe(B, 1)))))).toBe("23503")
    const comandos = {
      evento: inserirEvento(A, idDe(B, 1)),
      auditoria: inserirAuditoria(A, idDe(B, 1)),
      alias: inserirAlias(A, idDe(B, 1), "9".repeat(64)),
      candidatoPrimario: inserirCandidato(A, idDe(B, 1), idDe(A, 1)),
      candidatoSecundario: inserirCandidato(A, idDe(A, 1), idDe(B, 1)),
      substituta: sql`update entities.entity_registry set superseded_by_entity_id = ${idDe(B, 1)} where entity_id = ${idDe(A, 1)}`,
    }
    for (const [nome, comando] of Object.entries(comandos))
      expect(await sqlstate(agente(A, (tx) => tx.execute(comando))), nome).toBe("23503")
    expect(await sqlstate(comChave(inserirTransacao(A, 2, idDe(A, 1), idDe(A, 1))))).toBe("ok")
  })

  it("app_agent_rw insere em todas as tabelas da própria conta, lê a impressão e tem só os privilégios da política", async () => {
    const C = "c".repeat(64)
    const [conta, ...demais] = inserirTudo(C)
    await db.execute(conta)
    await db.insert(schema.chaveMestra).values({ impressao: HASH })
    await agente(C, async (tx) => {
      for (const comando of demais) await tx.execute(comando)
    })
    for (const tabela of COM_CONTA) expect(await agente(C, (tx) => contas(tx, tabela)), tabela).toEqual([C])
    expect(await agente(C, (tx) => tx.select().from(schema.chaveMestra))).toHaveLength(1)
    expect(await concessoes(db, "app_agent_rw")).toEqual([
      ...COM_CONTA.map((t) => `${t}:SELECT`),
      ...COM_CONTA.filter((t) => t !== "security.accounts").map((t) => `${t}:INSERT`),
      "security.chave_mestra:SELECT",
      "entities.dedup_candidates:UPDATE(resolution_status,resolved_at,resolved_by)",
      "entities.entity_registry:UPDATE(canonical_fingerprint,current_version,payload_jsonb,pii_envelope,status,superseded_by_entity_id,tombstone_reason,updated_at)",
      "idempotency.keys:UPDATE(attempt_count,last_error_code,locked_until,response_body,response_status,state,tx_id,updated_at)",
    ].sort())
  })

  it("app_agent_rw grava na própria conta, e os gatilhos cuidam de updated_at", async () => {
    const envelope = Buffer.from([0, 1, 255])
    await agente(A, async (tx) => {
      await tx.insert(schema.entidades).values({
        entityId: idDe(A, 3), accountHash: A, entityType: "plano", naturalKeyHash: "3".repeat(64),
        canonicalFingerprint: HASH, payloadJsonb: {}, piiEnvelope: envelope,
      })
      await tx.execute(inserirVersao(A, idDe(A, 3)))
      await tx.execute(sql`update entities.entity_registry set current_version = 2, updated_at = 'epoch' where entity_id = ${idDe(A, 3)}`)
      await tx.execute(sql`update idempotency.keys set state = 'failed_retryable', updated_at = 'epoch'`)
    })
    const [entidade] = await agente(A, (tx) => tx.select().from(schema.entidades).where(sql`entity_id = ${idDe(A, 3)}`))
    const [chave] = await agente(A, (tx) => tx.select().from(schema.chavesIdempotencia))
    expect(entidade.piiEnvelope).toEqual(envelope)
    expect(entidade.currentVersion).toBe(2)
    expect(entidade.updatedAt.getFullYear()).toBeGreaterThan(2000)
    expect(chave.updatedAt.getFullYear()).toBeGreaterThan(2000)
  })

  it("UPDATE e DELETE falham com 42501 em transactions, entity_versions, entity_aliases e agent_action_log", async () => {
    for (const tabela of APPEND_ONLY) {
      expect(await sqlstate(agente(A, (tx) => tx.execute(redatar(tabela)))), tabela).toBe("42501")
      expect(await sqlstate(agente(A, (tx) => tx.execute(sql`delete from ${sql.raw(tabela)}`))), tabela).toBe("42501")
    }
  })

  it("até o superusuário recebe 42501 ao alterar uma tabela append-only", async () => {
    for (const tabela of APPEND_ONLY) {
      expect(await sqlstate(db.execute(redatar(tabela))), tabela).toBe("42501")
      expect(await sqlstate(db.execute(sql`delete from ${sql.raw(tabela)}`)), tabela).toBe("42501")
    }
  })

  it("app_agent_rw não tem DELETE nem TRUNCATE em nenhuma tabela dos cinco schemas", async () => {
    const tabelas = await linhas<{ nome: string; apaga: boolean }>(db, sql`
      select c.oid::regclass::text as nome, has_table_privilege('app_agent_rw', c.oid, 'DELETE, TRUNCATE') as apaga
      from pg_class c where c.relkind = 'r' and c.relnamespace::regnamespace::text in ${CINCO_SCHEMAS}`)
    expect(tabelas).toHaveLength(COM_CONTA.length + 1)
    expect(tabelas.filter((t) => t.apaga)).toEqual([])
  })

  it("todas as tabelas com account_hash têm RLS ativa e forçada", async () => {
    const tabelas = await linhas<{ nome: string; protegida: boolean }>(db, sql`
      select c.oid::regclass::text as nome, c.relrowsecurity and c.relforcerowsecurity as protegida
      from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'account_hash' where c.relkind = 'r'`)
    expect(tabelas.map((t) => t.nome).sort()).toEqual([...COM_CONTA].sort())
    expect(tabelas.filter((t) => !t.protegida)).toEqual([])
  })

  it("duas entidades ativas com a mesma chave natural falham com 23505; superseded libera a chave", async () => {
    const repetida = inserirEntidade(A, 3, "1".repeat(64))
    expect(await sqlstate(agente(A, (tx) => tx.execute(repetida)))).toBe("23505")
    await agente(A, (tx) => tx.execute(sql`
      update entities.entity_registry set status = 'superseded', superseded_by_entity_id = ${idDe(A, 2)} where entity_id = ${idDe(A, 1)}`))
    expect(await sqlstate(agente(A, (tx) => tx.execute(repetida)))).toBe("ok")
  })

  it("campos imutáveis da entidade falham com 42501 e tombstoned não muda mais de estado (22023)", async () => {
    const mudar = (mudanca: SQL) => sql`update entities.entity_registry set ${mudanca} where entity_id = ${idDe(A, 1)}`
    const imutaveis = [
      sql`account_hash = ${B}`, sql`entity_id = gen_random_uuid()`, sql`entity_type = 'outro'`,
      sql`natural_key_hash = ${HASH}`, sql`created_at = 'epoch'`,
    ]
    for (const mudanca of imutaveis) {
      expect(await sqlstate(db.execute(mudar(mudanca)))).toBe("42501")
      expect(await sqlstate(agente(A, (tx) => tx.execute(mudar(mudanca))))).toBe("42501")
    }
    await agente(A, (tx) => tx.execute(mudar(sql`status = 'tombstoned'`)))
    for (const estado of ["archived", "superseded", "active"])
      expect(await sqlstate(agente(A, (tx) => tx.execute(mudar(sql`status = ${estado}`)))), estado).toBe("22023")
  })

  it("depois do commit, a mesma conexão sem set_config lê zero linhas", async () => {
    const url = process.env.TEST_DATABASE_URL
    const cliente = url ? postgres(url, { max: 1 }) : null
    const unica: Db = cliente ? drizzle(cliente, { schema }) : db
    try {
      expect(await como(unica, "app_agent_rw", A, (tx) => contas(tx, "ledger.transactions"))).toEqual([A])
      expect(await como(unica, "app_agent_rw", null, (tx) => contas(tx, "ledger.transactions"))).toEqual([])
    } finally {
      await cliente?.end()
    }
  })

  it("app_provisioning_rw só cria e atualiza a conta do contexto", async () => {
    const C = "c".repeat(64)
    const provisionar = <T>(conta: string | null, tarefa: (tx: Db) => Promise<T>) => como(db, "app_provisioning_rw", conta, tarefa)
    expect(await sqlstate(provisionar(null, (tx) => tx.execute(inserirConta(C))))).toBe("42501")
    expect(await sqlstate(provisionar(A, (tx) => tx.execute(inserirConta(C))))).toBe("42501")
    expect(await sqlstate(provisionar(C, (tx) => tx.execute(inserirConta(C))))).toBe("ok")
    expect(await provisionar(C, (tx) => contas(tx, "security.accounts"))).toEqual([C])
    await provisionar(C, (tx) => tx.execute(sql`update security.accounts set status = 'suspended', updated_at = 'epoch'`))
    const [criada] = await provisionar(C, (tx) => tx.select().from(schema.contas))
    expect(criada.status).toBe("suspended")
    expect(criada.updatedAt.getFullYear()).toBeGreaterThan(2000)
    expect(await sqlstate(provisionar(C, (tx) => tx.execute(sql`update security.accounts set external_subject_ref = 'x'`)))).toBe("42501")
    expect(await concessoes(db, "app_provisioning_rw")).toEqual([
      "security.accounts:INSERT", "security.accounts:SELECT", "security.accounts:UPDATE(kms_key_ref,status,updated_at)",
    ])
  })

  it("app_outbox_worker só alcança ledger.outbox_events", async () => {
    const worker = <T>(tarefa: (tx: Db) => Promise<T>) => como(db, "app_outbox_worker", null, tarefa)
    expect(await worker((tx) => contas(tx, "ledger.outbox_events"))).toEqual([A, B])
    expect(await sqlstate(worker((tx) => tx.execute(sql`update ledger.outbox_events set status = 'published'`)))).toBe("ok")
    expect(await sqlstate(worker((tx) => tx.execute(sql`update ledger.outbox_events set payload = '{}'`)))).toBe("42501")
    for (const tabela of COM_CONTA.filter((t) => t !== "ledger.outbox_events"))
      expect(await sqlstate(worker((tx) => contas(tx, tabela))), tabela).toBe("42501")
    expect(await concessoes(db, "app_outbox_worker")).toEqual([
      "ledger.outbox_events:SELECT", "ledger.outbox_events:UPDATE(attempts,last_error,next_retry_at,published_at,status)",
    ])
  })

  it("criarce_app não é superusuário, não ignora RLS e não lê planos nem plano_secoes", async () => {
    const [papel] = await linhas(db, sql`
      select rolcanlogin, rolsuper, rolbypassrls, rolinherit, rolcreatedb, rolcreaterole, rolreplication
      from pg_roles where rolname = 'criarce_app'`)
    expect(papel).toEqual({
      rolcanlogin: true, rolsuper: false, rolbypassrls: false, rolinherit: false,
      rolcreatedb: false, rolcreaterole: false, rolreplication: false,
    })
    for (const tabela of ["planos", "plano_secoes", "plano_avaliacoes", "plano_alteracoes", ...COM_CONTA])
      expect(await sqlstate(como(db, "criarce_app", A, (tx) => tx.execute(sql`select 1 from ${sql.raw(tabela)}`))), tabela).toBe("42501")
    expect(await concessoes(db, "criarce_app")).toEqual([
      ...["DELETE", "INSERT", "SELECT", "UPDATE"].map((p) => `public.codigos_login:${p}`),
      ...["oauth_accounts", "senhas_login", "sessoes"].flatMap((t) => ["INSERT", "SELECT", "UPDATE"].map((p) => `public.${t}:${p}`)),
      "public.startups_portfolio:SELECT",
      ...["INSERT", "SELECT", "UPDATE"].map((p) => `public.users:${p}`),
      "security.chave_mestra:SELECT",
    ])
    const membros = await linhas(db, sql`
      select r.rolname as papel, pg_has_role('criarce_app', r.oid, 'SET') as assume, pg_has_role('criarce_app', r.oid, 'USAGE') as herda
      from pg_auth_members m join pg_roles r on r.oid = m.roleid
      where m.member = 'criarce_app'::regrole order by 1`)
    expect(membros).toEqual([
      { papel: "app_agent_rw", assume: true, herda: false },
      { papel: "app_provisioning_rw", assume: true, herda: false },
    ])
  })

  it("security.chave_mestra aceita uma única impressão, em 64 hex", async () => {
    const guardar = (impressao: string) => sqlstate(Promise.resolve(db.insert(schema.chaveMestra).values({ impressao })))
    expect(await guardar("curta")).toBe("23514")
    expect(await guardar(HASH)).toBe("ok")
    expect(await guardar(HASH)).toBe("23505")
  })
})

const redatar = (tabela: string) => sql`update ${sql.raw(tabela)} set created_at = 'epoch'`

type Mutavel = (typeof MUTAVEIS)[number]

// Sem WHERE nem RETURNING e com valor constante: ler uma coluna aplicaria também a política de SELECT e esconderia uma de UPDATE aberta.
const atualizarTudo = (db: Db, { tabela, coluna, valor }: Mutavel) =>
  db.execute(sql`update ${sql.raw(tabela)} set ${sql.identifier(coluna)} = ${valor}`)

const valores = async (db: Db, { tabela, coluna }: Mutavel): Promise<Record<string, string>> => {
  const lidos = await linhas<{ conta: string; valor: string }>(db, sql`
    select account_hash as conta, string_agg(distinct ${sql.identifier(coluna)}, ',') as valor from ${sql.raw(tabela)} group by 1`)
  return Object.fromEntries(lidos.map((l) => [l.conta, l.valor]))
}

// column_privileges repete os privilégios da tabela inteira: só entram os concedidos por coluna.
const concessoes = async (db: Db, papel: string) =>
  (await linhas<{ concessao: string }>(db, sql`
    select table_schema || '.' || table_name || ':' || privilege_type as concessao
    from information_schema.role_table_grants where grantee = ${papel}
    union all
    select table_schema || '.' || table_name || ':' || privilege_type || '(' || string_agg(column_name, ',' order by column_name) || ')'
    from information_schema.column_privileges c where grantee = ${papel} and not exists (
      select from information_schema.role_table_grants t
      where (t.grantee, t.table_schema, t.table_name, t.privilege_type) = (c.grantee, c.table_schema, c.table_name, c.privilege_type))
    group by table_schema, table_name, privilege_type`)).map((l) => l.concessao).sort()
