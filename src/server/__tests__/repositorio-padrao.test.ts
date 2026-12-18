import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

let dir: string
const urlAnterior = process.env.DATABASE_URL

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "criarce-padrao-"))
  process.env.PLANS_DIR = dir
  delete process.env.DATABASE_URL
  vi.resetModules()
})
afterEach(async () => {
  if (urlAnterior === undefined) delete process.env.DATABASE_URL
  else process.env.DATABASE_URL = urlAnterior
  await rm(dir, { recursive: true, force: true })
})

describe("repositorioPadrao", () => {
  it("sem DATABASE_URL usa o repositório em arquivo do PLANS_DIR", async () => {
    const { repositorioPadrao, criarRepositorioArquivo } = await import("@/server/plan-repository")
    const criado = await criarRepositorioArquivo(dir).criar("Padaria")
    expect((await repositorioPadrao().listar()).map((p) => p.id)).toEqual([criado.id])
  })

  it("com DATABASE_URL inalcançável lança BancoIndisponivelError e não grava em arquivo", async () => {
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { repositorioPadrao, criarRepositorioArquivo, BancoIndisponivelError } = await import("@/server/plan-repository")
    const repo = repositorioPadrao()
    await expect(repo.listar()).rejects.toBeInstanceOf(BancoIndisponivelError)
    await expect(repo.criar("A")).rejects.toBeInstanceOf(BancoIndisponivelError)
    expect(await criarRepositorioArquivo(dir).listar()).toEqual([])
  })

  it("devolve a mesma instância por processo", async () => {
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { repositorioPadrao } = await import("@/server/plan-repository")
    expect(repositorioPadrao()).toBe(repositorioPadrao())
  })
})

describe("falhaDeConexao", () => {
  const comCodigo = (code: string, cause?: unknown) => Object.assign(new Error("x"), { code }, cause ? { cause } : {})

  it("classifica conexão (08006, 57P01, ECONNREFUSED) mesmo aninhada em cause", async () => {
    const { falhaDeConexao } = await import("@/server/plan-repository")
    expect(falhaDeConexao(comCodigo("08006"))).toBe(true)
    expect(falhaDeConexao(comCodigo("57P01"))).toBe(true)
    expect(falhaDeConexao(new Error("wrap", { cause: comCodigo("ECONNREFUSED") }))).toBe(true)
  })

  it("não classifica erro de dados (23505) nem erro sem código", async () => {
    const { falhaDeConexao } = await import("@/server/plan-repository")
    expect(falhaDeConexao(comCodigo("23505"))).toBe(false)
    expect(falhaDeConexao(new Error("outro"))).toBe(false)
  })
})
