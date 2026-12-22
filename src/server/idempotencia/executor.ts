import { randomUUID } from "node:crypto"
import { and, eq, sql } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { acoesAuditadas, chavesIdempotencia, eventosSaida, transacoes } from "@/server/db/schema"
import { hashRequisicao } from "@/server/seguranca/canonico"
import { comConta, type Conta } from "@/server/seguranca/conta"

export type Pedido = { operacao: string; chave: string; conteudo: unknown; correlationId?: string }
export type Efeito = {
  entityId: string
  versao: number
  status: number
  antes: string | null
  depois: string
  delta?: Record<string, string>
  evento?: { tipo: string; payload: Record<string, string> }
}
export type Recusa = { recusa: string; status: number }
export type Resultado =
  | { tipo: "executado" | "repetido"; status: number; entityId: string; versao: number }
  | { tipo: "recusado"; status: number; motivo: string }
  | { tipo: "pendente"; status: 202 }
  | { tipo: "em_andamento"; status: 409; esperarS: number }
  | { tipo: "divergente"; status: 409 }

type Executar = (tx: Db) => Promise<Efeito | Recusa>
type Desfecho = Pick<typeof acoesAuditadas.$inferInsert, "outcome" | "txId" | "metadata">
type Contexto = {
  conta: Conta
  // Colunas comuns à chave e à transação.
  base: { accountHash: string; operation: string; idempotencyKey: string; requestHash: string }
  correlationId: string
}

export const FORMATO_CHAVE = /^[A-Za-z0-9:_-]{16,128}$/
const LIMITE_TENTATIVAS = 5
const LEASE = sql`now() + interval '2 minutes'`

const daChave = ({ base }: Contexto) =>
  and(
    eq(chavesIdempotencia.accountHash, base.accountHash),
    eq(chavesIdempotencia.operation, base.operation),
    eq(chavesIdempotencia.idempotencyKey, base.idempotencyKey),
  )

const auditar = (tx: Db, { base, correlationId }: Contexto, desfecho: Desfecho) => {
  const { operation: actionName, ...comum } = base
  return tx.insert(acoesAuditadas).values({ ...comum, actionName, correlationId, ...desfecho })
}

// Só o código: a mensagem do banco e a do Drizzle citam os valores da consulta.
function codigoDoErro(erro: unknown): string {
  if (!(erro instanceof Error)) return "desconhecido"
  const { code } = (erro.cause ?? erro) as { code?: unknown }
  return typeof code === "string" ? code : erro.name
}

// O savepoint desfaz o que o efeito gravou antes de recusar, inclusive depois de um erro de SQL capturado por ele.
async function tentar(tx: Db, efeito: Executar): Promise<Efeito | Recusa> {
  let recusa: Recusa | undefined
  try {
    return await tx.transaction(async (ponto) => {
      const r = await efeito(ponto)
      if (!("recusa" in r)) return r
      recusa = r
      return ponto.rollback()
    })
  } catch (erro) {
    if (recusa) return recusa
    throw erro
  }
}

// Efeito, ledger, evento, chave concluída e auditoria, na transação do claim.
async function concluir(tx: Db, ctx: Contexto, efeito: Executar): Promise<Resultado> {
  const { conta, base, correlationId } = ctx
  const r = await tentar(tx, efeito)
  const txId = randomUUID()
  const transacao = { ...base, txId, correlationId, actorType: conta.ator.tipo, actorId: conta.ator.id }
  const fechamento = { txId, responseStatus: r.status, lockedUntil: null }

  if ("recusa" in r) {
    await tx.insert(transacoes).values({ ...transacao, status: "rejected" })
    await tx.update(chavesIdempotencia).set({ ...fechamento, state: "failed_terminal", lastErrorCode: r.recusa }).where(daChave(ctx))
    await auditar(tx, ctx, { outcome: "denied", txId, metadata: { motivo: r.recusa } })
    return { tipo: "recusado", status: r.status, motivo: r.recusa }
  }

  const { entityId, versao, status, evento } = r
  await tx.insert(transacoes).values({
    ...transacao,
    entityId,
    status: "committed",
    payloadDelta: r.delta ?? {},
    beforeStateHash: r.antes,
    afterStateHash: r.depois,
  })
  if (evento) await tx.insert(eventosSaida).values({ accountHash: base.accountHash, txId, eventType: evento.tipo, payload: evento.payload })
  await tx
    .update(chavesIdempotencia)
    .set({ ...fechamento, state: "succeeded", responseBody: { entityId, versao }, lastErrorCode: null })
    .where(daChave(ctx))
  await auditar(tx, ctx, { outcome: "executed", txId })
  return { tipo: "executado", status, entityId, versao }
}

// Matriz da seção 6.2 da política para uma chave que já existe.
async function reencontrar(tx: Db, ctx: Contexto, efeito: Executar): Promise<Resultado> {
  const [chave] = await tx
    .select({
      requestHash: chavesIdempotencia.requestHash,
      state: chavesIdempotencia.state,
      status: chavesIdempotencia.responseStatus,
      corpo: chavesIdempotencia.responseBody,
      motivo: chavesIdempotencia.lastErrorCode,
      tentativas: chavesIdempotencia.attemptCount,
      // Nulo quando o lease venceu.
      esperarS: sql<number | null>`case when locked_until > now() then least(120, ceil(extract(epoch from locked_until - now())))::int end`,
    })
    .from(chavesIdempotencia)
    .where(daChave(ctx))
    .for("update")

  if (chave.requestHash !== ctx.base.requestHash) {
    await auditar(tx, ctx, { outcome: "conflict_mismatch" })
    return { tipo: "divergente", status: 409 }
  }
  if (chave.state === "succeeded") {
    await auditar(tx, ctx, { outcome: "replayed" })
    return { tipo: "repetido", status: chave.status as number, ...(chave.corpo as { entityId: string; versao: number }) }
  }
  if (chave.state === "failed_terminal") {
    await auditar(tx, ctx, { outcome: "replayed" })
    return { tipo: "recusado", status: chave.status ?? 409, motivo: chave.motivo ?? "falha_terminal" }
  }
  if (chave.state === "awaiting_approval") {
    await auditar(tx, ctx, { outcome: "paused_hitl" })
    return { tipo: "pendente", status: 202 }
  }
  if (chave.state === "processing" && chave.esperarS !== null) {
    await auditar(tx, ctx, { outcome: "dedup_blocked" })
    return { tipo: "em_andamento", status: 409, esperarS: chave.esperarS }
  }
  if (chave.tentativas >= LIMITE_TENTATIVAS) {
    const motivo = "limite_de_tentativas"
    await tx
      .update(chavesIdempotencia)
      .set({ state: "failed_terminal", responseStatus: 409, lastErrorCode: motivo, lockedUntil: null })
      .where(daChave(ctx))
    await auditar(tx, ctx, { outcome: "denied", metadata: { motivo } })
    return { tipo: "recusado", status: 409, motivo }
  }
  await tx
    .update(chavesIdempotencia)
    .set({ state: "processing", attemptCount: chave.tentativas + 1, lockedUntil: LEASE })
    .where(daChave(ctx))
  return concluir(tx, ctx, efeito)
}

// Com a mesma chave em outra transação aberta, o insert espera ela terminar: confirmada, há conflito; desfeita, este claim vale.
async function reivindicar(tx: Db, ctx: Contexto, efeito: Executar): Promise<Resultado> {
  const novas = await tx
    .insert(chavesIdempotencia)
    .values({ ...ctx.base, state: "processing", lockedUntil: LEASE })
    .onConflictDoNothing()
    .returning({ state: chavesIdempotencia.state })
  return novas.length ? concluir(tx, ctx, efeito) : reencontrar(tx, ctx, efeito)
}

export async function executar(db: Db, conta: Conta, pedido: Pedido, efeito: Executar): Promise<Resultado> {
  const { operacao, chave, conteudo, correlationId = randomUUID() } = pedido
  if (!FORMATO_CHAVE.test(chave)) throw new Error("Chave de idempotência fora do formato")
  const requestHash = hashRequisicao(conta.dek, operacao, conteudo)
  const ctx: Contexto = {
    conta,
    base: { accountHash: conta.accountHash, operation: operacao, idempotencyKey: chave, requestHash },
    correlationId,
  }
  try {
    return await comConta(db, conta, (tx) => reivindicar(tx, ctx, efeito))
  } catch (erro) {
    const registro = { outcome: "error", metadata: { codigo: codigoDoErro(erro) } }
    // Se o registro também falhar, o erro original é o que importa a quem chamou.
    await comConta(db, conta, (tx) => auditar(tx, ctx, registro)).catch(() => undefined)
    throw erro
  }
}

export async function auditarRecusa(db: Db, conta: Conta, acao: string, motivo: string, chave?: string): Promise<void> {
  const { accountHash } = conta
  // Chave fora do formato é texto livre de quem chamou: pode conter dado pessoal.
  const idempotencyKey = chave && FORMATO_CHAVE.test(chave) ? chave : null
  await comConta(db, conta, (tx) =>
    tx.insert(acoesAuditadas).values({
      accountHash,
      idempotencyKey,
      correlationId: randomUUID(),
      actionName: acao,
      outcome: "denied",
      metadata: { motivo },
    }),
  )
}
