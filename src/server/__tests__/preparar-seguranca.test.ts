// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { sql } from "drizzle-orm"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import type { Db } from "@/server/db/cliente"
import { contas, planos, planoSecoes } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { linhasDoPlano } from "@/server/planos-legados"

// O script roda inteiro, só com a conexão trocada pelo banco de teste.
const banco = vi.hoisted(() => ({ db: undefined as unknown, encerrar: vi.fn() }))
vi.mock("@/server/db/cliente", () => ({ criarDb: () => banco.db, encerrarDb: banco.encerrar }))
// A senha é do papel, que os outros testes compartilham.
vi.mock("@/server/seguranca/preparar", async (original) => ({
  ...(await original<typeof import("@/server/seguranca/preparar")>()),
  prepararLoginDoApp: async () => {},
}))

let db: Db
let dir: string
let erros: string[]

beforeEach(async () => {
  db = await criarDbTeste()
  banco.db = db
  banco.encerrar.mockClear()
  dir = mkdtempSync(join(tmpdir(), "script-"))
  vi.stubEnv("CHAVES_DIR", dir)
  vi.stubEnv("DATABASE_URL", "postgres://teste")
  erros = []
  vi.spyOn(console, "log").mockImplementation(() => {})
  vi.spyOn(console, "error").mockImplementation((linha: string) => void erros.push(linha))
})
afterEach(() => {
  process.exitCode = undefined
  rmSync(dir, { recursive: true, force: true })
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

// A consulta na URL faz o script rodar de novo sem recarregar os módulos que ele usa.
let vez = 0
async function rodar() {
  process.exitCode = undefined
  erros.length = 0
  await import(/* @vite-ignore */ `../../../scripts/preparar-seguranca.ts?vez=${++vez}`)
  expect(banco.encerrar).toHaveBeenCalled()
  return process.exitCode ?? 0
}

it("plano com defeito é avisado e não impede o início; os demais são convertidos", async () => {
  for (const id of ["bom", "ruim"]) {
    const antigas = linhasDoPlano({ ...planoPadrao("Plano"), id })
    await db.insert(planos).values(antigas.plano)
    await db.insert(planoSecoes).values(antigas.secoes)
  }
  await db.update(planoSecoes).set({ dados: "conteúdo sigiloso" }).where(sql`plano_id = 'ruim' and secao = 'capa'`)
  expect(await rodar()).toBe(0)
  expect(erros).toEqual(["Falha no plano ruim: ZodError: capa", expect.stringMatching(/tabela antiga.*npm run db:migrar/)])
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining("1 inseridos"))
})

it("falha geral na conversão termina com código 1, sem culpar o plano", async () => {
  await db.insert(planos).values(linhasDoPlano({ ...planoPadrao("Plano"), id: "bom" }).plano)
  await db.insert(contas).values({ accountHash: "0".repeat(64), externalSubjectRef: "sem-login" })
  expect(await rodar()).toBe(1)
  expect(erros).toEqual([expect.stringMatching(/^Preparo interrompido: A chave mestra não corresponde/)])
})

it("falha no preparo das chaves termina com código 1", async () => {
  expect(await rodar()).toBe(0)
  rmSync(join(dir, "mestra"))
  expect(await rodar()).toBe(1)
  expect(erros).toEqual([expect.stringMatching(/Restaure o arquivo do backup/)])
  vi.stubEnv("DATABASE_URL", "")
  expect(await rodar()).toBe(1)
  expect(erros).toEqual([expect.stringContaining("DATABASE_URL não definida")])
})
