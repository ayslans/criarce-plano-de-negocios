import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MESTRA_TESTE } from "@/server/db/teste"

let dir: string
let dirChaves: string
const urlAnterior = process.env.DATABASE_URL

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "criarce-padrao-"))
  dirChaves = await mkdtemp(join(tmpdir(), "criarce-chaves-"))
  process.env.PLANS_DIR = dir
  vi.stubEnv("CHAVES_DIR", dirChaves)
  delete process.env.DATABASE_URL
  vi.resetModules()
})
afterEach(async () => {
  if (urlAnterior === undefined) delete process.env.DATABASE_URL
  else process.env.DATABASE_URL = urlAnterior
  vi.unstubAllEnvs()
  for (const pasta of [dir, dirChaves]) await rm(pasta, { recursive: true, force: true })
})

describe("repositorioPadrao", () => {
  it("sem DATABASE_URL usa o repositório em arquivo do PLANS_DIR", async () => {
    const { repositorioPadrao, criarRepositorioArquivo } = await import("@/server/plan-repository")
    const criado = await criarRepositorioArquivo(dir).criar("Padaria")
    expect((await repositorioPadrao(null).listar()).map((p) => p.id)).toEqual([criado.id])
  })

  it("com DATABASE_URL inalcançável lança BancoIndisponivelError e não grava em arquivo", async () => {
    await writeFile(join(dirChaves, "mestra"), MESTRA_TESTE)
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { repositorioPadrao, criarRepositorioArquivo, BancoIndisponivelError } = await import("@/server/plan-repository")
    const repo = repositorioPadrao(null)
    await expect(repo.listar()).rejects.toBeInstanceOf(BancoIndisponivelError)
    await expect(repo.criar("A")).rejects.toBeInstanceOf(BancoIndisponivelError)
    expect(await criarRepositorioArquivo(dir).listar()).toEqual([])
  })

  it("com DATABASE_URL e sem o arquivo da chave mestra lança ChaveMestraError antes de consultar", async () => {
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { repositorioPadrao } = await import("@/server/plan-repository")
    const { ChaveMestraError } = await import("@/server/seguranca/conta")
    expect(() => repositorioPadrao(null)).toThrow(ChaveMestraError)
  })

  it("arquivo da chave malformado ou ilegível lança ChaveMestraError com a causa", async () => {
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { repositorioPadrao } = await import("@/server/plan-repository")
    const { ChaveMestraError } = await import("@/server/seguranca/conta")
    const lancado = () => {
      try {
        return repositorioPadrao(null)
      } catch (erro) {
        return erro
      }
    }
    await writeFile(join(dirChaves, "mestra"), "curta")
    expect(lancado()).toBeInstanceOf(ChaveMestraError)
    expect(lancado()).toMatchObject({ cause: { message: "Arquivo de chave inválido: mestra" } })
    await rm(join(dirChaves, "mestra"))
    await mkdir(join(dirChaves, "mestra"))
    expect(lancado()).toBeInstanceOf(ChaveMestraError)
    expect(lancado()).toMatchObject({ cause: { code: "EISDIR" } })
  })

  it("lê a chave mestra uma vez por processo, e a ausência não fica memorizada", async () => {
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { repositorioPadrao } = await import("@/server/plan-repository")
    expect(() => repositorioPadrao(null)).toThrow()
    await writeFile(join(dirChaves, "mestra"), MESTRA_TESTE)
    expect(() => repositorioPadrao(null)).not.toThrow()
    await rm(join(dirChaves, "mestra"))
    expect(() => repositorioPadrao(null)).not.toThrow()
  })

  it("em arquivo devolve a mesma instância por processo, para manter a fila", async () => {
    const { repositorioPadrao } = await import("@/server/plan-repository")
    expect(repositorioPadrao(null)).toBe(repositorioPadrao(null))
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
