import { randomBytes } from "node:crypto"
import { and, eq, gt, isNull } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { sessoes } from "@/server/db/schema"
import { hashToken } from "./cripto"

// O UUID é o mesmo em todos os logins da pessoa; o hash é de um login só.
export type Acesso = { usuarioId: string; sessaoHash: string }

export const VALIDADE_SESSAO_S = 7 * 24 * 60 * 60

export async function criarSessao(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url")
  await db.insert(sessoes).values({ tokenHash: hashToken(token), userId, expiraEm: new Date(Date.now() + VALIDADE_SESSAO_S * 1000) })
  return token
}

export async function acessoDaSessao(db: Db, token: string): Promise<Acesso | null> {
  const [sessao] = await db
    .select({ usuarioId: sessoes.userId, sessaoHash: sessoes.tokenHash })
    .from(sessoes)
    .where(and(eq(sessoes.tokenHash, hashToken(token)), gt(sessoes.expiraEm, new Date()), isNull(sessoes.encerradaEm)))
  return sessao ?? null
}

export async function encerrarSessao(db: Db, token: string): Promise<void> {
  await db
    .update(sessoes)
    .set({ encerradaEm: new Date() })
    .where(and(eq(sessoes.tokenHash, hashToken(token)), isNull(sessoes.encerradaEm)))
}
