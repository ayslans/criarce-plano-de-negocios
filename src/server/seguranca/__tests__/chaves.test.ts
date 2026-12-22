// @vitest-environment node
import { createHmac, randomBytes } from "node:crypto"
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { accountHash, criarSegredo, derivarChaves, dirChaves, impressaoDaChave, lerMestra, naturalKeyHash } from "../chaves"

const gravacao = vi.hoisted(() => ({ falhar: false, opcoes: [] as unknown[], pastas: [] as unknown[] }))
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof import("node:fs")>()
  const writeFileSync: typeof fs.writeFileSync = (arquivo, dados, opcoes) => {
    gravacao.opcoes.push(opcoes)
    fs.writeFileSync(arquivo, dados, opcoes)
    if (gravacao.falhar) throw Object.assign(new Error("disco cheio"), { code: "ENOSPC" })
  }
  const openSync: typeof fs.openSync = (pasta, ...resto) => {
    gravacao.pastas.push(pasta)
    return fs.openSync(pasta, ...resto)
  }
  return { ...fs, writeFileSync, openSync }
})

const hmac = (chave: Buffer, texto: string) => createHmac("sha256", chave).update(texto).digest("hex")

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "chaves-"))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
  vi.unstubAllEnvs()
})

describe("arquivos de chave", () => {
  it("dirChaves usa CHAVES_DIR ou data/chaves", () => {
    vi.stubEnv("CHAVES_DIR", undefined)
    expect(dirChaves()).toBe("data/chaves")
    vi.stubEnv("CHAVES_DIR", dir)
    expect(dirChaves()).toBe(dir)
  })

  it("lerMestra devolve null sem arquivo", () => {
    expect(lerMestra(dir)).toBeNull()
  })

  it("criarSegredo grava uma vez e repete o mesmo valor", () => {
    const pasta = join(dir, "nova")
    const valor = criarSegredo(pasta, "mestra")
    expect(valor).toMatch(/^[0-9a-f]{64}$/)
    expect(readFileSync(join(pasta, "mestra"), "utf8")).toBe(valor)
    expect(criarSegredo(pasta, "mestra")).toBe(valor)
    expect(lerMestra(pasta)).toEqual(Buffer.from(valor, "hex"))
    expect(readdirSync(pasta)).toEqual(["mestra"])
    if (process.platform !== "win32") expect(statSync(join(pasta, "mestra")).mode & 0o777).toBe(0o600)
  })

  it("criarSegredo leva a chave ao disco antes de dar o nome final", () => {
    criarSegredo(dir, "mestra")
    expect(gravacao.opcoes.at(-1)).toMatchObject({ flush: true })
  })

  it("criarSegredo sincroniza toda pasta criada e a que recebeu a primeira delas", () => {
    const [a, b, c] = [join(dir, "a"), join(dir, "a", "b"), join(dir, "a", "b", "c")]
    gravacao.pastas.length = 0
    criarSegredo(c, "mestra")
    expect(gravacao.pastas).toEqual(expect.arrayContaining([c, b, a, dir]))
  })

  it("gravação que falha não deixa arquivo", () => {
    gravacao.falhar = true
    try {
      expect(() => criarSegredo(dir, "mestra")).toThrow("disco cheio")
    } finally {
      gravacao.falhar = false
    }
    expect(readdirSync(dir)).toEqual([])
  })

  it("chamadas concorrentes convergem para um valor", async () => {
    const valores = await Promise.all(Array.from({ length: 5 }, async () => criarSegredo(dir, "senha-app")))
    expect(new Set(valores).size).toBe(1)
  })

  it("conteúdo inválido lança sem citar o conteúdo", () => {
    for (const ruim of ["", "segredo-vazado", "ab".repeat(31), "zz".repeat(32)]) {
      writeFileSync(join(dir, "mestra"), ruim)
      expect(() => lerMestra(dir)).toThrow(/^Arquivo de chave inválido: mestra$/)
      expect(() => criarSegredo(dir, "mestra")).toThrow(/^Arquivo de chave inválido: mestra$/)
    }
  })

  it("arquivo ilegível lança em vez de devolver null", () => {
    criarSegredo(join(dir, "mestra"), "mestra") // "mestra" vira pasta, e a leitura falha sem ENOENT
    expect(() => lerMestra(dir)).toThrow()
  })
})

describe("derivação", () => {
  const mestra = randomBytes(32)
  const chaves = derivarChaves(mestra)

  it("separa chave de hash e chave de cifra", () => {
    expect(chaves.hash.toString("hex")).toBe(hmac(mestra, "criarce|hash|v1"))
    expect(chaves.cifra.toString("hex")).toBe(hmac(mestra, "criarce|cifra|v1"))
    expect(chaves.hash.equals(chaves.cifra)).toBe(false)
  })

  it("calcula impressão, conta e chave natural com a chave de hash", () => {
    expect(impressaoDaChave(chaves)).toBe(hmac(chaves.hash, "v1|impressao"))
    expect(accountHash(chaves, "a")).toBe(hmac(chaves.hash, "v1|conta|a"))
    expect(accountHash(chaves, "a")).not.toBe(accountHash(chaves, "b"))
    expect(naturalKeyHash(chaves, "plano", "p1")).toBe(hmac(chaves.hash, "v1|plano|p1"))
  })
})
