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
const MUTAVEIS = ["entities.entity_registry", "entities.dedup_candidates", "idempotency.keys"]
const COM_CONTA = [...APPEND_ONLY, ...MUTAVEIS, "ledger.outbox_events", "security.accounts"]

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

const inserirAlias = (conta: string, entidade: string) => sql`
  insert into entities.entity_aliases (account_hash, entity_type, alias_natural_key_hash, canonical_entity_id, reason)
  values (${conta}, 'plano', ${HASH}, ${entidade}, 'teste')`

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
  sql`insert into entities.dedup_candidates (account_hash, entity_type, primary_entity_id, secondary_entity_id, match_score, match_rule)
      values (${conta}, 'plano', ${idDe(conta, 1)}, ${idDe(conta, 2)}, 0.5, 'teste')`,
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
    for (const tabela of MUTAVEIS) expect(await agente(null, (tx) => atualizar(tx, tabela)), tabela).toEqual([])
  })

  it("com o hash de A, não lê, não atualiza e não insere em nome de B", async () => {
    for (const tabela of COM_CONTA) expect(await agente(A, (tx) => contas(tx, tabela)), tabela).toEqual([A])
    for (const comando of inserirTudo(B)) expect(await sqlstate(agente(A, (tx) => tx.execute(comando)))).toBe("42501")
    for (const tabela of MUTAVEIS) {
      const alteradas = await agente(A, (tx) => atualizar(tx, tabela))
      expect(new Set(alteradas), tabela).toEqual(new Set([A]))
    }
  })

  it("com o hash de A, transação e versão não referenciam entidade ou tx de B", async () => {
    const comChave = (comando: SQL) => agente(A, async (tx) => {
      await tx.execute(inserirChave(A, 2))
      await tx.execute(comando)
    })
    expect(await sqlstate(comChave(inserirTransacao(A, 2, idDe(B, 1))))).toBe("23503")
    expect(await sqlstate(comChave(inserirTransacao(A, 2, null, idDe(B, 1))))).toBe("23503")
    expect(await sqlstate(agente(A, (tx) => tx.execute(inserirVersao(A, idDe(B, 1)))))).toBe("23503")
    expect(await sqlstate(agente(A, (tx) => tx.execute(inserirEvento(A, idDe(B, 1)))))).toBe("23503")
    expect(await sqlstate(agente(A, (tx) => tx.execute(inserirAuditoria(A, idDe(B, 1)))))).toBe("23503")
    expect(await sqlstate(comChave(inserirTransacao(A, 2, idDe(A, 1), idDe(A, 1))))).toBe("ok")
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
      expect(await sqlstate(agente(A, (tx) => atualizar(tx, tabela))), tabela).toBe("42501")
      expect(await sqlstate(agente(A, (tx) => tx.execute(sql`delete from ${sql.raw(tabela)}`))), tabela).toBe("42501")
    }
  })

  it("até o superusuário recebe 42501 ao alterar uma tabela append-only", async () => {
    for (const tabela of APPEND_ONLY) {
      expect(await sqlstate(atualizar(db, tabela)), tabela).toBe("42501")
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
    const suspender = sql`update security.accounts set status = 'suspended' returning account_hash as conta`
    expect(await provisionar(C, (tx) => linhas(tx, suspender))).toEqual([{ conta: C }])
    expect(await sqlstate(provisionar(C, (tx) => tx.execute(sql`update security.accounts set external_subject_ref = 'x'`)))).toBe("42501")
    expect(await concessoes(db, "app_provisioning_rw")).toEqual(["security.accounts:INSERT", "security.accounts:SELECT"])
  })

  it("app_outbox_worker só alcança ledger.outbox_events", async () => {
    const worker = <T>(tarefa: (tx: Db) => Promise<T>) => como(db, "app_outbox_worker", null, tarefa)
    expect(await worker((tx) => contas(tx, "ledger.outbox_events"))).toEqual([A, B])
    expect(await sqlstate(worker((tx) => tx.execute(sql`update ledger.outbox_events set status = 'published'`)))).toBe("ok")
    expect(await sqlstate(worker((tx) => tx.execute(sql`update ledger.outbox_events set payload = '{}'`)))).toBe("42501")
    for (const tabela of COM_CONTA.filter((t) => t !== "ledger.outbox_events"))
      expect(await sqlstate(worker((tx) => contas(tx, tabela))), tabela).toBe("42501")
    expect(await concessoes(db, "app_outbox_worker")).toEqual(["ledger.outbox_events:SELECT"])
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
      ...["oauth_accounts", "sessoes"].flatMap((t) => ["INSERT", "SELECT", "UPDATE"].map((p) => `public.${t}:${p}`)),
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

// Atribuir a coluna a ela mesma basta para acionar privilégio, política e gatilho.
const COLUNA: Record<string, string> = {
  "entities.entity_registry": "status",
  "entities.dedup_candidates": "resolution_status",
  "idempotency.keys": "state",
}
async function atualizar(db: Db, tabela: string) {
  const coluna = sql.identifier(COLUNA[tabela] ?? "created_at")
  const alteradas = await linhas<{ conta: string }>(db,
    sql`update ${sql.raw(tabela)} set ${coluna} = ${coluna} returning account_hash as conta`)
  return alteradas.map((l) => l.conta)
}

const concessoes = async (db: Db, papel: string) =>
  (await linhas<{ concessao: string }>(db, sql`
    select table_schema || '.' || table_name || ':' || privilege_type as concessao
    from information_schema.role_table_grants where grantee = ${papel} order by 1`)).map((l) => l.concessao).sort()
