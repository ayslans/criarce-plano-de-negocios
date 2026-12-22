import { and, eq, sql } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { oauthAccounts, users } from "@/server/db/schema"
import { cifrar } from "./cripto"

export type LoginGoogle = {
  sub: string
  email: string
  nome: string | null
  avatarUrl: string | null
  accessToken: string
  refreshToken: string | null
  expiraEm: Date
  escopo: string
}

const PROVEDOR = "google"

// Quem chama já recusou e-mail não verificado pelo Google.
export async function gravarLoginGoogle(db: Db, login: LoginGoogle, chave: Buffer): Promise<string> {
  const { sub, nome: name, avatarUrl, escopo: scope } = login
  const tokens = {
    accessTokenEncrypted: cifrar(login.accessToken, chave),
    refreshTokenEncrypted: login.refreshToken ? cifrar(login.refreshToken, chave) : null,
    tokenExpiresAt: login.expiraEm,
    scope,
  }

  return db.transaction(async (tx) => {
    const [vinculo] = await tx
      .select({ userId: oauthAccounts.userId })
      .from(oauthAccounts)
      .where(and(eq(oauthAccounts.provider, PROVEDOR), eq(oauthAccounts.providerAccountId, sub)))

    // Upsert em vez de consultar e inserir: no primeiro login simultâneo, a segunda transação
    // espera a primeira e recebe a linha dela.
    const candidato =
      vinculo?.userId ??
      (
        await tx
          .insert(users)
          .values({ email: login.email.toLowerCase(), emailVerified: true })
          .onConflictDoUpdate({ target: users.email, set: { emailVerified: true } })
          .returning({ id: users.id })
      )[0].id

    // O dono é o que ficou gravado no vínculo, que pode ter sido criado por outra transação.
    const [{ userId }] = await tx
      .insert(oauthAccounts)
      .values({ userId: candidato, provider: PROVEDOR, providerAccountId: sub, ...tokens })
      .onConflictDoUpdate({
        target: [oauthAccounts.provider, oauthAccounts.providerAccountId],
        set: {
          ...tokens,
          // O Google nem sempre devolve refresh token: o que já existe não é apagado.
          refreshTokenEncrypted: sql`coalesce(excluded.refresh_token_encrypted, ${oauthAccounts.refreshTokenEncrypted})`,
          updatedAt: new Date(),
        },
      })
      .returning({ userId: oauthAccounts.userId })

    await tx.update(users).set({ name, avatarUrl, updatedAt: new Date() }).where(eq(users.id, userId))
    return userId
  })
}
