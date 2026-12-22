// @vitest-environment node
import { randomBytes } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { oauthAccounts, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { decifrar } from "../cripto"
import { ContaEmConflitoError, gravarLoginGoogle, type LoginGoogle } from "../usuarios"

const chave = randomBytes(32)
const login: LoginGoogle = {
  sub: "sub-1",
  email: "ana@exemplo.com",
  nome: "Ana",
  avatarUrl: "https://exemplo.com/ana.png",
  accessToken: "token-de-acesso",
  refreshToken: null,
  expiraEm: new Date(Date.now() + 3_600_000),
  escopo: "openid email profile",
}

describe("gravarLoginGoogle", () => {
  let db: Db
  beforeEach(async () => {
    db = await criarDbTeste()
  })

  it("primeiro login cria um usuário e um vínculo, com tokens cifrados", async () => {
    await gravarLoginGoogle(db, login, chave)
    const [conta] = await db.select().from(oauthAccounts)
    expect(await db.select().from(users)).toHaveLength(1)
    expect(conta.accessTokenEncrypted).not.toContain(login.accessToken)
    expect(decifrar(conta.accessTokenEncrypted!, chave)).toBe(login.accessToken)
  })

  it("login seguinte não duplica, atualiza o access token e preserva o refresh token", async () => {
    const id = await gravarLoginGoogle(db, { ...login, refreshToken: "r1" }, chave)
    expect(await gravarLoginGoogle(db, { ...login, accessToken: "novo", refreshToken: null }, chave)).toBe(id)
    const contas = await db.select().from(oauthAccounts)
    expect(contas).toHaveLength(1)
    expect(decifrar(contas[0].accessTokenEncrypted!, chave)).toBe("novo")
    expect(decifrar(contas[0].refreshTokenEncrypted!, chave)).toBe("r1")
  })

  it("login seguinte atualiza nome e foto do usuário", async () => {
    await gravarLoginGoogle(db, login, chave)
    await gravarLoginGoogle(db, { ...login, nome: "Ana Lima", avatarUrl: null }, chave)
    const [usuario] = await db.select().from(users)
    expect([usuario.name, usuario.avatarUrl]).toEqual(["Ana Lima", null])
  })

  it("reutiliza o usuário de mesmo e-mail, sem diferenciar maiúsculas", async () => {
    const [u] = await db.insert(users).values({ email: "ana@exemplo.com", emailVerified: true }).returning()
    expect(await gravarLoginGoogle(db, { ...login, email: "Ana@Exemplo.com" }, chave)).toBe(u.id)
  })

  it("usuário de mesmo e-mail ainda não verificado não é assumido, e nada é gravado", async () => {
    await db.insert(users).values({ email: "ana@exemplo.com", emailVerified: false })
    const antes = await db.select().from(users)
    await expect(gravarLoginGoogle(db, login, chave)).rejects.toBeInstanceOf(ContaEmConflitoError)
    expect(await db.select().from(users)).toEqual(antes)
    expect(await db.select().from(oauthAccounts)).toEqual([])
  })

  it("mesmo sub com outro e-mail continua sendo o mesmo usuário, e o e-mail acompanha", async () => {
    const id = await gravarLoginGoogle(db, login, chave)
    expect(await gravarLoginGoogle(db, { ...login, email: "Novo@Exemplo.com" }, chave)).toBe(id)
    const usuarios = await db.select().from(users)
    expect(usuarios.map((u) => u.email)).toEqual(["novo@exemplo.com"])
  })

  it("e-mail novo que já é de outro usuário não é copiado", async () => {
    const id = await gravarLoginGoogle(db, login, chave)
    await db.insert(users).values({ email: "bia@exemplo.com", emailVerified: true })
    expect(await gravarLoginGoogle(db, { ...login, email: "bia@exemplo.com", nome: "Ana B" }, chave)).toBe(id)
    const [ana] = await db.select().from(users).where(eq(users.id, id))
    expect([ana.email, ana.name]).toEqual(["ana@exemplo.com", "Ana B"])
  })

  it("outra conta Google com o mesmo e-mail não assume o usuário, e nada é gravado", async () => {
    await gravarLoginGoogle(db, login, chave)
    const antes = [await db.select().from(users), await db.select().from(oauthAccounts)]
    const erro = await gravarLoginGoogle(db, { ...login, sub: "sub-2", nome: "Outra", avatarUrl: null }, chave).catch((e) => e)
    expect(erro).toBeInstanceOf(ContaEmConflitoError)
    expect(erro.message).not.toMatch(/sub-|@/)
    expect([await db.select().from(users), await db.select().from(oauthAccounts)]).toEqual(antes)
  })

  it("primeiros logins simultâneos do mesmo sub geram um usuário e um vínculo", async () => {
    // Abre as conexões do pool antes: sem isso o Postgres real pode atender os logins em fila.
    await Promise.all(Array.from({ length: 5 }, () => db.execute(sql`select pg_sleep(0.05)`)))
    const ids = await Promise.all(Array.from({ length: 5 }, () => gravarLoginGoogle(db, login, chave)))
    expect(new Set(ids).size).toBe(1)
    expect(await db.select().from(users)).toHaveLength(1)
    expect(await db.select().from(oauthAccounts)).toHaveLength(1)
  })
})
