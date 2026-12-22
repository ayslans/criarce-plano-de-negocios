import { randomBytes } from "node:crypto"
import { and, eq, gt, lte } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { sessoes } from "@/server/db/schema"
import { hashToken } from "./cripto"

export const VALIDADE_SESSAO_S = 7 * 24 * 60 * 60

export async function criarSessao(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url")
  await db.delete(sessoes).where(lte(sessoes.expiraEm, new Date()))
  await db.insert(sessoes).values({ tokenHash: hashToken(token), userId, expiraEm: new Date(Date.now() + VALIDADE_SESSAO_S * 1000) })
  return token
}

export async function usuarioDaSessao(db: Db, token: string): Promise<string | null> {
  const [sessao] = await db
    .select({ userId: sessoes.userId })
    .from(sessoes)
    .where(and(eq(sessoes.tokenHash, hashToken(token)), gt(sessoes.expiraEm, new Date())))
  return sessao?.userId ?? null
}

export async function encerrarSessao(db: Db, token: string): Promise<void> {
  await db.delete(sessoes).where(eq(sessoes.tokenHash, hashToken(token)))
}
