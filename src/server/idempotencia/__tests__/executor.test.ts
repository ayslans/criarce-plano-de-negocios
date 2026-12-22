// @vitest-environment node
import { randomUUID } from "node:crypto"
import { asc, sql } from "drizzle-orm"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Db } from "@/server/db/cliente"
import { acoesAuditadas, chavesIdempotencia, entidades, eventosSaida, transacoes, versoesEntidade } from "@/server/db/schema"
import { criarDbTeste, linhas } from "@/server/db/teste"
import { hashRequisicao } from "@/server/seguranca/canonico"
import { derivarChaves } from "@/server/seguranca/chaves"
import { abrirConta, type Conta } from "@/server/seguranca/conta"
import { auditarRecusa, executar, type Efeito, type Pedido, type Recusa } from "../executor"

const HASH = "0".repeat(64)
const chaves = derivarChaves(Buffer.alloc(32, 1))
const acesso = { usuarioId: "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11", sessaoHash: "5".repeat(64) }
const pedido: Pedido = { operacao: "plano.criar", chave: "chave-de-teste-0001", conteudo: { nome: "Padaria" } }

describe("executar", () => {
  let db: Db
  let conta: Conta

  // Insere uma entidade e a versão 1, como fará o repositório de planos.
  const criarEntidade = (dono: Conta) =>
    vi.fn(async (tx: Db): Promise<Efeito | Recusa> => {
      const entityId = randomUUID()
      const comum = { accountHash: dono.accountHash, entityId, canonicalFingerprint: HASH, payloadJsonb: {} }
      const natural = entityId.replaceAll("-", "").repeat(2)
      await tx.insert(entidades).values({ ...comum, entityType: "plano", naturalKeyHash: natural })
      await tx.insert(versoesEntidade).values({ ...comum, version: 1, statusAtVersion: "active", createdByActor: dono.ator.id })
      return {
        entityId, versao: 1, status: 201, antes: null, depois: HASH,
        delta: { secao: "criacao" }, evento: { tipo: "plano.criado", payload: { entityId } },
      }
    })

  const semear = (campos: Partial<typeof chavesIdempotencia.$inferInsert> & { state: string }, prazo?: string) =>
    db.insert(chavesIdempotencia).values({
      accountHash: conta.accountHash,
      operation: pedido.operacao,
      idempotencyKey: pedido.chave,
      requestHash: hashRequisicao(conta.dek, pedido.operacao, pedido.conteudo),
      lockedUntil: prazo ? sql`now() + ${prazo}::interval` : null,
      ...campos,
    })

  const auditoria = async () =>
    (await db.select().from(acoesAuditadas).orderBy(asc(acoesAuditadas.createdAt))).map((l) => l.outcome)
  const chaveGravada = async () => (await db.select().from(chavesIdempotencia))[0]

  beforeEach(async () => {
    db = await criarDbTeste()
    conta = await abrirConta(db, chaves, acesso)
  })

  it("a mesma chave duas vezes: mesmo resultado, 1 transação, 1 evento, auditoria executed e replayed", async () => {
    const efeito = criarEntidade(conta)
    const correlationId = randomUUID()
    const primeiro = await executar(db, conta, { ...pedido, correlationId }, efeito)
    const segundo = await executar(db, conta, pedido, efeito)

    const [entidade, ...outras] = await db.select().from(entidades)
    expect(outras).toEqual([])
    expect(primeiro).toEqual({ tipo: "executado", status: 201, entityId: entidade.entityId, versao: 1 })
    expect(segundo).toEqual({ ...primeiro, tipo: "repetido" })
    expect(efeito).toHaveBeenCalledTimes(1)

    const gravadas = await db.select().from(transacoes)
    expect(gravadas).toHaveLength(1)
    expect(gravadas[0]).toMatchObject({
      accountHash: conta.accountHash, operation: pedido.operacao, idempotencyKey: pedido.chave,
      entityId: entidade.entityId, correlationId, causationId: null, actorType: "user", actorId: acesso.sessaoHash,
      status: "committed", payloadDelta: { secao: "criacao" }, beforeStateHash: null, afterStateHash: HASH,
    })
    expect(await db.select().from(eventosSaida)).toMatchObject([
      { txId: gravadas[0].txId, eventType: "plano.criado", payload: { entityId: entidade.entityId } },
    ])
    expect(await chaveGravada()).toMatchObject({
      state: "succeeded", responseStatus: 201, responseBody: { entityId: entidade.entityId, versao: 1 },
      txId: gravadas[0].txId, attemptCount: 1, lockedUntil: null, lastErrorCode: null,
    })
    expect(await auditoria()).toEqual(["executed", "replayed"])
  })

  it("10 pedidos simultâneos com a mesma chave executam o efeito uma vez", async () => {
    const criar = criarEntidade(conta)
    // A pausa mantém o primeiro claim aberto enquanto os outros chegam ao índice único.
    const efeito = vi.fn(async (tx: Db) => {
      await tx.execute(sql`select pg_sleep(0.2)`)
      return criar(tx)
    })
    const resultados = await Promise.all(Array.from({ length: 10 }, () => executar(db, conta, pedido, efeito)))
    expect(efeito).toHaveBeenCalledTimes(1)
    expect(resultados.map((r) => r.tipo).sort()).toEqual(["executado", ...Array<string>(9).fill("repetido")])
    expect(new Set(resultados.map((r) => "entityId" in r && r.entityId)).size).toBe(1)
    expect(await db.select().from(entidades)).toHaveLength(1)
    expect(await db.select().from(transacoes)).toHaveLength(1)
    expect((await auditoria()).sort()).toEqual(["executed", ...Array<string>(9).fill("replayed")])
  })

  it("se o primeiro de dois pedidos simultâneos falha, o que esperava executa", async () => {
    const criar = criarEntidade(conta)
    let execucoes = 0
    const efeito = async (tx: Db) => {
      const primeira = ++execucoes === 1
      await tx.execute(sql`select pg_sleep(0.1)`)
      if (primeira) throw new Error("queda")
      return criar(tx)
    }
    const resultados = await Promise.allSettled([1, 2].map(() => executar(db, conta, pedido, efeito)))
    expect(resultados.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"])
    expect(await db.select().from(transacoes)).toMatchObject([{ status: "committed" }])
    expect((await auditoria()).sort()).toEqual(["error", "executed"])
  })

  it("mesma chave com outro conteúdo: divergente, sem efeito, auditoria conflict_mismatch", async () => {
    await executar(db, conta, pedido, criarEntidade(conta))
    const efeito = criarEntidade(conta)
    const outro = { ...pedido, conteudo: { nome: "Oficina" } }
    expect(await executar(db, conta, outro, efeito)).toEqual({ tipo: "divergente", status: 409 })
    expect(efeito).not.toHaveBeenCalled()
    expect(await db.select().from(transacoes)).toHaveLength(1)
    expect(await auditoria()).toEqual(["executed", "conflict_mismatch"])
  })

  it.each(["processing", "awaiting_approval", "failed_retryable", "failed_terminal"])(
    "a divergência vem antes do estado %s",
    async (state) => {
      await semear({ state, requestHash: HASH, attemptCount: 5 }, "-1 second")
      const antes = await chaveGravada()
      const efeito = criarEntidade(conta)
      expect(await executar(db, conta, pedido, efeito)).toEqual({ tipo: "divergente", status: 409 })
      expect(efeito).not.toHaveBeenCalled()
      expect(await chaveGravada()).toEqual(antes)
    },
  )

  it("processing com lease vencido é retomado com attempt_count + 1 e uma transação", async () => {
    await semear({ state: "processing" }, "-1 second")
    expect(await executar(db, conta, pedido, criarEntidade(conta))).toMatchObject({ tipo: "executado", status: 201 })
    expect(await chaveGravada()).toMatchObject({ state: "succeeded", attemptCount: 2, lockedUntil: null })
    expect(await db.select().from(transacoes)).toHaveLength(1)
    expect(await auditoria()).toEqual(["executed"])
  })

  it("processing com lease válido: em_andamento com esperarS entre 1 e 120, sem efeito", async () => {
    await semear({ state: "processing" }, "90 seconds")
    const efeito = criarEntidade(conta)
    const resultado = await executar(db, conta, pedido, efeito)
    expect(resultado).toEqual({ tipo: "em_andamento", status: 409, esperarS: expect.any(Number) })
    const { esperarS } = resultado as { esperarS: number }
    expect(esperarS).toBeGreaterThan(60)
    expect(esperarS).toBeLessThanOrEqual(90)
    expect(efeito).not.toHaveBeenCalled()
    expect(await db.select().from(transacoes)).toEqual([])
    expect(await auditoria()).toEqual(["dedup_blocked"])
  })

  it("esperarS nunca passa do lease de 2 minutos", async () => {
    await semear({ state: "processing" }, "10 minutes")
    expect(await executar(db, conta, pedido, criarEntidade(conta))).toMatchObject({ tipo: "em_andamento", esperarS: 120 })
  })

  it("awaiting_approval: pendente, sem efeito", async () => {
    await semear({ state: "awaiting_approval" })
    const efeito = criarEntidade(conta)
    expect(await executar(db, conta, pedido, efeito)).toEqual({ tipo: "pendente", status: 202 })
    expect(efeito).not.toHaveBeenCalled()
    expect(await chaveGravada()).toMatchObject({ state: "awaiting_approval", attemptCount: 1 })
    expect(await auditoria()).toEqual(["paused_hitl"])
  })

  it("failed_retryable reexecuta; na 5ª tentativa vira failed_terminal sem executar", async () => {
    await semear({ state: "failed_retryable", attemptCount: 4, lastErrorCode: "queda" })
    expect(await executar(db, conta, pedido, criarEntidade(conta))).toMatchObject({ tipo: "executado" })
    expect(await chaveGravada()).toMatchObject({ state: "succeeded", attemptCount: 5, lastErrorCode: null })

    const esgotada = { ...pedido, chave: "chave-de-teste-0002" }
    await semear({ state: "failed_retryable", attemptCount: 5, idempotencyKey: esgotada.chave })
    const efeito = criarEntidade(conta)
    const recusado = { tipo: "recusado", status: 409, motivo: "limite_de_tentativas" }
    expect(await executar(db, conta, esgotada, efeito)).toEqual(recusado)
    expect(await executar(db, conta, esgotada, efeito)).toEqual(recusado)
    expect(efeito).not.toHaveBeenCalled()
    const [gravada] = await db.select().from(chavesIdempotencia).where(sql`idempotency_key = ${esgotada.chave}`)
    expect(gravada).toMatchObject({ state: "failed_terminal", attemptCount: 5, lockedUntil: null, txId: null })
    expect(await db.select().from(transacoes)).toHaveLength(1)
    expect(await auditoria()).toEqual(["executed", "denied", "replayed"])
  })

  it("processing com lease vencido na 5ª tentativa também vira failed_terminal", async () => {
    await semear({ state: "processing", attemptCount: 5 }, "-1 second")
    const efeito = criarEntidade(conta)
    expect(await executar(db, conta, pedido, efeito)).toMatchObject({ tipo: "recusado" })
    expect(efeito).not.toHaveBeenCalled()
    expect(await chaveGravada()).toMatchObject({ state: "failed_terminal", lockedUntil: null })
  })

  it("recusa grava failed_terminal, transação rejected e auditoria denied, e repete igual", async () => {
    const efeito = vi.fn(async () => ({ recusa: "plano_inexistente", status: 404 }))
    const primeiro = await executar(db, conta, pedido, efeito)
    expect(primeiro).toEqual({ tipo: "recusado", status: 404, motivo: "plano_inexistente" })
    expect(await executar(db, conta, pedido, efeito)).toEqual(primeiro)
    expect(efeito).toHaveBeenCalledTimes(1)
    const [transacao, ...outras] = await db.select().from(transacoes)
    expect(outras).toEqual([])
    expect(transacao).toMatchObject({ status: "rejected", entityId: null, payloadDelta: {} })
    expect(await chaveGravada()).toMatchObject({
      state: "failed_terminal", responseStatus: 404, responseBody: null, lastErrorCode: "plano_inexistente", txId: transacao.txId,
    })
    expect(await auditoria()).toEqual(["denied", "replayed"])
  })

  const recusasAposEscrita: [string, (tx: Db) => Promise<unknown>][] = [
    ["insere uma entidade", (tx) => criarEntidade(conta)(tx)],
    [
      "captura um erro do banco",
      async (tx) => {
        await criarEntidade(conta)(tx)
        // Versão de uma entidade que não existe: viola a chave estrangeira e aborta a transação.
        const orfa = { accountHash: conta.accountHash, entityId: randomUUID(), version: 1, canonicalFingerprint: HASH }
        const escrita = tx.insert(versoesEntidade).values({ ...orfa, payloadJsonb: {}, statusAtVersion: "active", createdByActor: "teste" })
        await expect(escrita).rejects.toMatchObject({ cause: { code: "23503" } })
      },
    ],
  ]
  it.each(recusasAposEscrita)("efeito que %s e depois recusa não deixa nada gravado", async (_, escrever) => {
    const efeito = vi.fn(async (tx: Db) => {
      await escrever(tx)
      return { recusa: "plano_inexistente", status: 404 }
    })
    const primeiro = await executar(db, conta, pedido, efeito)
    expect(primeiro).toEqual({ tipo: "recusado", status: 404, motivo: "plano_inexistente" })
    expect(await executar(db, conta, pedido, efeito)).toEqual(primeiro)
    expect(efeito).toHaveBeenCalledTimes(1)
    for (const tabela of [entidades, versoesEntidade]) expect(await db.select().from(tabela)).toEqual([])
    expect(await db.select().from(transacoes)).toMatchObject([{ status: "rejected", entityId: null }])
    expect(await chaveGravada()).toMatchObject({ state: "failed_terminal", responseStatus: 404 })
    expect(await auditoria()).toEqual(["denied", "replayed"])
  })

  it("o efeito roda como app_agent_rw e com o hash da conta", async () => {
    const contexto = vi.fn()
    await executar(db, conta, pedido, async (tx) => {
      contexto((await linhas(tx, sql`select current_user::text as usuario, current_setting('app.account_hash') as conta`))[0])
      return { recusa: "teste", status: 404 }
    })
    expect(contexto).toHaveBeenCalledWith({ usuario: "app_agent_rw", conta: conta.accountHash })
  })

  it("exceção no efeito não deixa chave nem transação e registra error na auditoria", async () => {
    const criar = criarEntidade(conta)
    const falha = new Error("falhou com ana@exemplo.com")
    const promessa = executar(db, conta, pedido, async (tx) => {
      await criar(tx)
      throw falha
    })
    await expect(promessa).rejects.toBe(falha)
    for (const tabela of [chavesIdempotencia, transacoes, entidades, eventosSaida]) expect(await db.select().from(tabela)).toEqual([])
    const registros = await db.select().from(acoesAuditadas)
    expect(registros).toMatchObject([{ outcome: "error", txId: null, idempotencyKey: pedido.chave, metadata: { codigo: "Error" } }])
    expect(JSON.stringify(registros)).not.toContain("ana@exemplo.com")
  })

  it("erro do banco no efeito vai para a auditoria só com o código", async () => {
    await expect(executar(db, conta, pedido, (tx) => tx.execute(sql`select 1 / 0`) as never)).rejects.toThrow()
    expect(await db.select().from(acoesAuditadas)).toMatchObject([{ outcome: "error", metadata: { codigo: "22012" } }])
  })

  it("se a auditoria do erro também falha, o erro original é o que sobe", async () => {
    const falha = new Error("original")
    // correlation_id é uuid: com este valor, a linha de auditoria é recusada pelo banco.
    const promessa = executar(db, conta, { ...pedido, correlationId: "invalido" }, async () => {
      throw falha
    })
    await expect(promessa).rejects.toBe(falha)
    expect(await auditoria()).toEqual([])
  })

  it("a mesma chave em contas ou operações diferentes são intenções independentes", async () => {
    const outra = await abrirConta(db, chaves, null)
    const resultados = [
      await executar(db, conta, pedido, criarEntidade(conta)),
      await executar(db, outra, pedido, criarEntidade(outra)),
      await executar(db, conta, { ...pedido, operacao: "plano.importar" }, criarEntidade(conta)),
    ]
    expect(resultados.map((r) => r.tipo)).toEqual(["executado", "executado", "executado"])
    expect(await db.select().from(transacoes)).toHaveLength(3)
  })

  it("chave fora do formato lança antes de abrir transação", async () => {
    const abrir = vi.spyOn(db, "transaction")
    for (const chave of ["", "a".repeat(15), "a".repeat(129), "chave com espaço 01", `${pedido.chave}\n`]) {
      const erro: unknown = await executar(db, conta, { ...pedido, chave }, criarEntidade(conta)).catch((e: unknown) => e)
      expect(erro).toBeInstanceOf(Error)
      if (chave) expect((erro as Error).message).not.toContain(chave)
    }
    expect(abrir).not.toHaveBeenCalled()
  })

  it("auditarRecusa registra denied com o motivo e não guarda chave fora do formato", async () => {
    await auditarRecusa(db, conta, "plano.criar", "corpo_invalido", pedido.chave)
    await auditarRecusa(db, conta, "plano.criar", "chave_invalida", "ana@exemplo.com")
    const registros = await db.select().from(acoesAuditadas).orderBy(asc(acoesAuditadas.createdAt))
    expect(registros).toMatchObject([
      { actionName: "plano.criar", outcome: "denied", idempotencyKey: pedido.chave, metadata: { motivo: "corpo_invalido" } },
      { actionName: "plano.criar", outcome: "denied", idempotencyKey: null, metadata: { motivo: "chave_invalida" } },
    ])
  })
})
