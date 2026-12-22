import { and, eq, ne, sql } from "drizzle-orm"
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

export class ContaEmConflitoError extends Error {
  constructor() {
    super("Este e-mail já está vinculado a outra conta Google.")
    this.name = "ContaEmConflitoError"
  }
}

// Quem chama já conferiu o código enviado ao e-mail, o que prova a posse dele.
export async function gravarLoginEmail(db: Db, email: string): Promise<string> {
  const verificado = { emailVerified: true, updatedAt: new Date() }
  const [{ id }] = await db
    .insert(users)
    .values({ email, ...verificado })
    .onConflictDoUpdate({ target: users.email, set: verificado })
    .returning({ id: users.id })
  return id
}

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

    // `users` é sempre travada antes de `oauth_accounts`: a mesma ordem nos dois caminhos evita deadlock.
    const email = login.email.toLowerCase()
    const perfil = { name, avatarUrl, updatedAt: new Date() }
    let candidato = vinculo?.userId
    if (candidato) {
      // O e-mail da conta Google pode mudar: acompanha, a menos que o novo já seja de outro usuário.
      const [outroDono] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), ne(users.id, candidato)))
      await tx.update(users).set(outroDono ? perfil : { ...perfil, email }).where(eq(users.id, candidato))
    } else {
      // Upsert em vez de consultar e inserir: no primeiro login simultâneo, a segunda transação
      // espera a primeira e recebe a linha dela.
      const [usuario] = await tx
        .insert(users)
        .values({ email, emailVerified: true, ...perfil })
        .onConflictDoUpdate({ target: users.email, set: perfil, setWhere: eq(users.emailVerified, true) })
        .returning({ id: users.id })
      // Usuário existente com e-mail não verificado não é assumido (proteção contra account takeover).
      if (!usuario) throw new ContaEmConflitoError()
      candidato = usuario.id

      // Com a linha travada, outro `sub` já vinculado significa outra conta Google: o erro desfaz tudo.
      const vinculados = await tx
        .select({ sub: oauthAccounts.providerAccountId })
        .from(oauthAccounts)
        .where(and(eq(oauthAccounts.userId, candidato), eq(oauthAccounts.provider, PROVEDOR)))
      if (vinculados.some((v) => v.sub !== sub)) throw new ContaEmConflitoError()
    }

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

    return userId
  })
}
