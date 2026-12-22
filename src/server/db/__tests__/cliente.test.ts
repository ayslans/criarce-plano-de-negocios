// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { criarDb, encerrarDb, urlDoApp } from "../cliente"

const SENHA = "ab".repeat(32)
const DONO = ["postgres://criarce@h/db", "postgres://criarce:x%40y@h:5433/db?connect_timeout=1"]

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "senha-"))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
  vi.unstubAllEnvs()
})

const comSenha = () => writeFileSync(join(dir, "senha-app"), SENHA)

describe("urlDoApp", () => {
  it("preenche a senha de criarce_app a partir do arquivo", () => {
    comSenha()
    expect(urlDoApp("postgres://criarce_app@h/db", dir)).toBe(`postgres://criarce_app:${SENHA}@h/db`)
    expect(urlDoApp("postgres://criarce_app@h:5433/db?connect_timeout=1", dir)).toBe(`postgres://criarce_app:${SENHA}@h:5433/db?connect_timeout=1`)
  })

  it.each(["postgres://criarce_app:propria@h/db", ...DONO])("não muda %s, nem lê o arquivo", (url) => {
    expect(urlDoApp(url, dir)).toBe(url)
  })

  it("sem o arquivo, lança citando db:migrar e sem expor a URL", () => {
    const tentar = () => urlDoApp("postgres://criarce_app@servidor-interno/db", dir)
    expect(tentar).toThrow(/npm run db:migrar/)
    expect(tentar).not.toThrow(/servidor-interno|postgres:/)
  })
})

describe("criarDb", () => {
  const conexao = (url: string) => {
    const { user, pass } = (criarDb(url) as unknown as { $client: { options: { user: string; pass: string } } }).$client.options
    return { user, pass }
  }

  it("conecta como criarce_app com a senha do arquivo; a falta dela não fica memorizada", () => {
    vi.stubEnv("CHAVES_DIR", dir)
    const url = "postgres://criarce_app@h/pool"
    expect(() => criarDb(url)).toThrow(/npm run db:migrar/)
    comSenha()
    expect(conexao(url)).toEqual({ user: "criarce_app", pass: SENHA })
  })

  it("encerrarDb fecha as conexões, e a próxima chamada abre outra", async () => {
    const url = "postgres://criarce:dono@h/encerrar"
    const antes = criarDb(url)
    await encerrarDb()
    expect(criarDb(url)).not.toBe(antes)
  })

  it("usa a URL de outro usuário como foi dada", () => {
    vi.stubEnv("CHAVES_DIR", dir)
    comSenha()
    expect(conexao("postgres://criarce:dono@h/pool")).toEqual({ user: "criarce", pass: "dono" })
  })
})
