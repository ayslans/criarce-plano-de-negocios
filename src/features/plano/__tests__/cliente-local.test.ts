import { beforeEach, describe, expect, it } from "vitest"
import { criarClienteLocal, IDS_DEMO } from "@/features/plano/cliente-planos"

describe("cliente local da demonstração", () => {
  beforeEach(() => localStorage.clear())
  const cliente = () => criarClienteLocal(localStorage)

  it("cria planos nos ids fixos da demonstração e lista do mais recente", async () => {
    const primeiro = await cliente().criar("Primeiro")
    const segundo = await cliente().criar("Segundo")
    expect([primeiro.id, segundo.id]).toEqual(["demo-1", "demo-2"])
    await cliente().salvarSecao("demo-1", "capa", { empresa: "Alfa", cliente: "" })
    expect((await cliente().listar()).map((p) => p.id)).toEqual(["demo-1", "demo-2"])
  })

  it("lista o plano pelo nome da empresa da capa", async () => {
    await cliente().criar("Novo plano")
    await cliente().salvarSecao("demo-1", "capa", { empresa: "Jangada Robótica", cliente: "" })
    expect((await cliente().listar())[0].nome).toBe("Jangada Robótica")
  })

  it("salva a seção validada e recupera após recarregar", async () => {
    await cliente().criar("Plano")
    await cliente().salvarSecao("demo-1", "capa", { empresa: "Sensora", cliente: "Ana" })
    const lido = await criarClienteLocal(localStorage).obter("demo-1")
    expect(lido.capa.empresa).toBe("Sensora")
  })

  it("recusa seção inválida sem gravar", async () => {
    await cliente().criar("Plano")
    await expect(cliente().salvarSecao("demo-1", "fofa", { forcas: "não é lista" })).rejects.toThrow()
    expect((await cliente().obter("demo-1")).fofa.forcas).toEqual([])
  })

  it("avisa quando os espaços da demonstração acabam", async () => {
    for (let i = 0; i < IDS_DEMO.length; i++) await cliente().criar("Plano")
    await expect(cliente().criar("Extra")).rejects.toThrow(`até ${IDS_DEMO.length} planos`)
  })

  it("trata plano inexistente e dado corrompido como ausente", async () => {
    localStorage.setItem("criarce:plano:demo-3", "{\"id\":1}")
    await expect(cliente().obter("demo-3")).rejects.toThrow("Plano não encontrado")
    expect(await cliente().listar()).toEqual([])
  })
})
