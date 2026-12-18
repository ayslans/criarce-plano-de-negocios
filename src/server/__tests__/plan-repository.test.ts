import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { criarRepositorioArquivo, idValido, type PlanRepository } from "@/server/plan-repository"

let dir: string
let repo: PlanRepository

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "criarce-"))
  repo = criarRepositorioArquivo(dir)
})
afterEach(() => rm(dir, { recursive: true, force: true }))

describe("repositório de planos em arquivo", () => {
  it("cria e obtém um plano", async () => {
    const criado = await repo.criar("Padaria")
    expect(criado.nome).toBe("Padaria")
    expect(await repo.obter(criado.id)).toEqual(criado)
  })

  it("devolve null para plano inexistente ou id inválido", async () => {
    expect(await repo.obter("inexistente")).toBeNull()
    expect(await repo.obter("../segredo")).toBeNull()
    expect(await repo.obter("a/b")).toBeNull()
  })

  it("salva uma seção e atualiza atualizadoEm", async () => {
    const criado = await repo.criar("Padaria")
    const capa = { ...criado.capa, empresa: "Padaria Sol" }
    const salvo = await repo.salvarSecao(criado.id, "capa", capa)
    expect(salvo.capa.empresa).toBe("Padaria Sol")
    expect(salvo.atualizadoEm >= criado.atualizadoEm).toBe(true)
    expect((await repo.obter(criado.id))?.capa.empresa).toBe("Padaria Sol")
  })

  it("rejeita seção inválida e plano inexistente", async () => {
    const criado = await repo.criar("Padaria")
    await expect(repo.salvarSecao(criado.id, "capa", { empresa: 42 })).rejects.toThrow()
    await expect(repo.salvarSecao("nao-existe", "capa", criado.capa)).rejects.toThrow(/não encontrado/)
  })

  it("lista planos com id, nome e atualizadoEm", async () => {
    const a = await repo.criar("A")
    const b = await repo.criar("B")
    const lista = await repo.listar()
    expect(lista.map((p) => p.id).sort()).toEqual([a.id, b.id].sort())
    expect(lista[0]).toEqual({ id: expect.any(String), nome: expect.any(String), atualizadoEm: expect.any(String) })
  })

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
})
