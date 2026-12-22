// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { sessoes, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { hashToken } from "../cripto"
import { criarSessao, encerrarSessao, usuarioDaSessao } from "../sessoes"

describe("sessões", () => {
  let db: Db
  let userId: string
  beforeEach(async () => {
    db = await criarDbTeste()
    const [usuario] = await db.insert(users).values({ email: "ana@exemplo.com" }).returning()
    userId = usuario.id
  })

  it("sessão vale até expirar ou ser encerrada, e o banco guarda só o hash", async () => {
    const token = await criarSessao(db, userId)
    expect(await usuarioDaSessao(db, token)).toBe(userId)
    expect((await db.select().from(sessoes))[0].tokenHash).toBe(hashToken(token))
    await db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) })
    expect(await usuarioDaSessao(db, token)).toBeNull()
  })

  it("encerrar a sessão impede o uso seguinte", async () => {
    const token = await criarSessao(db, userId)
    await encerrarSessao(db, token)
    expect(await usuarioDaSessao(db, token)).toBeNull()
  })

  it("dura 7 dias, e criar uma sessão apaga as expiradas", async () => {
    await criarSessao(db, userId)
    await db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) })
    const token = await criarSessao(db, userId)
    const linhas = await db.select().from(sessoes)
    expect(linhas.map((s) => s.tokenHash)).toEqual([hashToken(token)])
    expect(linhas[0].expiraEm.getTime() - Date.now()).toBeGreaterThan(6.99 * 86_400_000)
    expect(linhas[0].expiraEm.getTime() - Date.now()).toBeLessThanOrEqual(7 * 86_400_000)
  })
})
