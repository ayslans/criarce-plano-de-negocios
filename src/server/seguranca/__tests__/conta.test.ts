// @vitest-environment node
import { sql } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { acoesAuditadas, chaveMestra, contas } from "@/server/db/schema"
import { criarDbTeste, linhas } from "@/server/db/teste"
import { accountHash, derivarChaves, impressaoDaChave } from "../chaves"
import { abrirConta, ChaveMestraError, comConta, conferirChaveMestra, ContaInativaError, SEM_LOGIN } from "../conta"

const chaves = derivarChaves(Buffer.alloc(32, 1))
const outras = derivarChaves(Buffer.alloc(32, 2))
const acesso = { usuarioId: "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11", sessaoHash: "5".repeat(64) }

type Contexto = { usuario: string; conta: string | null }
// O pg_sleep mantém a conexão ocupada: consultas simultâneas passam por todas as conexões do pool.
const CONTEXTO = sql`select current_user::text as usuario, nullif(current_setting('app.account_hash', true), '') as conta, pg_sleep(0.05)::text`

describe("conta", () => {
  let db: Db

  beforeEach(async () => {
    db = await criarDbTeste()
  })

  it("a primeira abertura cria a conta e a segunda devolve a mesma DEK", async () => {
    const primeira = await abrirConta(db, chaves, acesso)
    const segunda = await abrirConta(db, chaves, { ...acesso, sessaoHash: "6".repeat(64) })
    expect(primeira).toEqual({
      accountHash: accountHash(chaves, acesso.usuarioId),
      dek: expect.any(Buffer),
      ator: { tipo: "user", id: acesso.sessaoHash },
    })
    expect(primeira.dek).toHaveLength(32)
    expect(segunda.dek.equals(primeira.dek)).toBe(true)
    expect(segunda.ator.id).toBe("6".repeat(64))
    const [linha, ...demais] = await db.select().from(contas)
    expect(demais).toEqual([])
    const guardada = Buffer.from(linha.kmsKeyRef ?? "", "base64")
    expect(guardada.length).toBeGreaterThan(32)
    expect(guardada.includes(primeira.dek)).toBe(false)
  })

  it("contas diferentes têm hash e DEK diferentes", async () => {
    const [a, b] = [await abrirConta(db, chaves, acesso), await abrirConta(db, chaves, null)]
    expect(a.accountHash).not.toBe(b.accountHash)
    expect(a.dek.equals(b.dek)).toBe(false)
  })

  it("5 aberturas concorrentes criam uma conta", async () => {
    const abertas = await Promise.all(Array.from({ length: 5 }, () => abrirConta(db, chaves, acesso)))
    expect(new Set(abertas.map((c) => c.dek.toString("hex"))).size).toBe(1)
    expect(await db.select().from(contas)).toHaveLength(1)
  })

  it("conta suspended lança ContaInativaError e deixa auditoria denied", async () => {
    const { accountHash: hash } = await abrirConta(db, chaves, acesso)
    await db.update(contas).set({ status: "suspended" })
    await expect(abrirConta(db, chaves, acesso)).rejects.toThrow(ContaInativaError)
    const auditoria = await db.select().from(acoesAuditadas)
    expect(auditoria).toMatchObject([{ accountHash: hash, outcome: "denied", metadata: { motivo: "conta_inativa" } }])
  })

  it("acesso nulo usa sem-login e ator system", async () => {
    const conta = await abrirConta(db, chaves, null)
    expect(conta.accountHash).toBe(accountHash(chaves, SEM_LOGIN))
    expect(conta.ator).toEqual({ tipo: "system", id: "sem-login" })
  })

  it("impressão ausente ou diferente no banco lança ChaveMestraError, e só o sucesso é memorizado", async () => {
    const recusa = async () => {
      const erro: unknown = await conferirChaveMestra(db, chaves).catch((e: unknown) => e)
      expect(erro).toBeInstanceOf(ChaveMestraError)
      expect((erro as Error).message).toContain("npm run db:migrar")
      expect((erro as Error).message).toContain("CHAVES_DIR")
      expect((erro as Error).message).not.toMatch(/[0-9a-f]{64}/)
    }
    await recusa()
    await db.insert(chaveMestra).values({ impressao: impressaoDaChave(outras) })
    await recusa()
    await db.update(chaveMestra).set({ impressao: impressaoDaChave(chaves) })
    await conferirChaveMestra(db, chaves)
    await db.update(chaveMestra).set({ impressao: impressaoDaChave(outras) })
    await expect(conferirChaveMestra(db, chaves)).resolves.toBeUndefined()
  })

  it("o sucesso memorizado de uma chave não vale para outra", async () => {
    await db.insert(chaveMestra).values({ impressao: impressaoDaChave(chaves) })
    await conferirChaveMestra(db, chaves)
    await expect(conferirChaveMestra(db, outras)).rejects.toThrow(ChaveMestraError)
  })

  it("comConta roda com current_user = app_agent_rw e o hash da conta", async () => {
    const hash = "a".repeat(64)
    const [contexto] = await comConta(db, { accountHash: hash }, (tx) => linhas<Contexto>(tx, CONTEXTO))
    expect(contexto).toMatchObject({ usuario: "app_agent_rw", conta: hash })
  })

  it("comConta não deixa papel nem conta na conexão depois de commit ou rollback", async () => {
    const [{ usuario }] = await linhas<Contexto>(db, CONTEXTO)
    const paralelo = <T>(tarefa: () => Promise<T>) => Promise.all(Array.from({ length: 5 }, tarefa))
    const conta = { accountHash: "a".repeat(64) }
    const conferir = async () => {
      for (const [contexto] of await paralelo(() => linhas<Contexto>(db, CONTEXTO)))
        expect(contexto).toMatchObject({ usuario, conta: null })
    }
    await paralelo(() => comConta(db, conta, (tx) => linhas(tx, CONTEXTO)))
    await conferir()
    await paralelo(() =>
      expect(
        comConta(db, conta, async (tx) => {
          await linhas(tx, CONTEXTO)
          throw new Error("desfaz")
        }),
      ).rejects.toThrow("desfaz"),
    )
    await conferir()
  })
})
