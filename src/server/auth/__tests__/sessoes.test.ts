// @vitest-environment node
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { sessoes, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { hashToken } from "../cripto"
import { acessoDaSessao, criarSessao, encerrarSessao } from "../sessoes"

describe("sessões", () => {
  let db: Db
  let userId: string
  beforeEach(async () => {
    db = await criarDbTeste()
    const [usuario] = await db.insert(users).values({ email: "ana@exemplo.com" }).returning()
    userId = usuario.id
  })

  it("sessão vale até expirar, e o banco guarda só o hash", async () => {
    const token = await criarSessao(db, userId)
    expect(await acessoDaSessao(db, token)).toEqual({ usuarioId: userId, sessaoHash: hashToken(token) })
    expect((await db.select().from(sessoes))[0].tokenHash).toBe(hashToken(token))
    await db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) })
    expect(await acessoDaSessao(db, token)).toBeNull()
  })

  it("encerrar bloqueia o acesso e mantém o hash com o horário da primeira saída", async () => {
    const token = await criarSessao(db, userId)
    const outra = await criarSessao(db, userId)
    await encerrarSessao(db, token)
    expect(await acessoDaSessao(db, token)).toBeNull()
    expect(await acessoDaSessao(db, outra)).not.toBeNull()
    const ler = async () => (await db.select().from(sessoes).where(eq(sessoes.tokenHash, hashToken(token))))[0]
    const primeira = await ler()
    expect(primeira.encerradaEm).toEqual(expect.any(Date))
    await new Promise((r) => setTimeout(r, 5))
    await encerrarSessao(db, token)
    expect(await ler()).toEqual(primeira)
  })

  it("cada login tem hash próprio, ligado ao mesmo usuário, e as sessões expiradas permanecem", async () => {
    await criarSessao(db, userId)
    await db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) })
    await criarSessao(db, userId)
    const linhas = await db.select().from(sessoes)
    expect(new Set(linhas.map((s) => s.tokenHash)).size).toBe(2)
    expect(linhas.map((s) => s.userId)).toEqual([userId, userId])
  })

  it("dura 7 dias", async () => {
    await criarSessao(db, userId)
    const [{ expiraEm }] = await db.select().from(sessoes)
    expect(expiraEm.getTime() - Date.now()).toBeGreaterThan(6.99 * 86_400_000)
    expect(expiraEm.getTime() - Date.now()).toBeLessThanOrEqual(7 * 86_400_000)
  })
})
