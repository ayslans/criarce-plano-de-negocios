import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { criarRepositorioArquivo, idValido, repositorioPadrao, type PlanRepository } from "@/server/plan-repository"
import { contratoRepositorio } from "./contrato-repositorio"

let dir: string
let repo: PlanRepository

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "criarce-"))
  repo = criarRepositorioArquivo(dir)
})
afterEach(() => rm(dir, { recursive: true, force: true }))

// O beforeEach acima roda antes do beforeEach do contrato (ordem de declaração), então `dir` já existe.
contratoRepositorio("arquivo", async () => criarRepositorioArquivo(dir))

describe("repositório de planos em arquivo", () => {
  it("lista vazia quando o diretório não existe", async () => {
    expect(await criarRepositorioArquivo(join(dir, "nada")).listar()).toEqual([])
  })

  it("não deixa arquivos temporários após gravar", async () => {
    const criado = await repo.criar("A")
    await repo.salvarSecao(criado.id, "capa", criado.capa)
    expect((await readdir(dir)).filter((f) => !f.endsWith(".json"))).toEqual([])
  })

  it("valida ids contra path traversal", () => {
    expect(idValido("abc-123_X")).toBe(true)
    expect(idValido("../x")).toBe(false)
    expect(idValido("a.b")).toBe(false)
    expect(idValido("")).toBe(false)
  })

  it("repositorioPadrao compartilha a fila entre chamadas (requisições)", async () => {
    process.env.PLANS_DIR = dir
    expect(repositorioPadrao(null)).toBe(repositorioPadrao(null))
    const criado = await repositorioPadrao(null).criar("A")
    await Promise.all([
      repositorioPadrao(null).salvarSecao(criado.id, "capa", { ...criado.capa, empresa: "Empresa" }),
      repositorioPadrao(null).salvarSecao(criado.id, "sumario", { ...criado.sumario, setor: "Setor" }),
    ])
    const lido = await repositorioPadrao(null).obter(criado.id)
    expect(lido?.capa.empresa).toBe("Empresa")
    expect(lido?.sumario.setor).toBe("Setor")
  })
})
