import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import type { PlanRepository } from "@/server/plan-repository"

// Comportamento que qualquer PlanRepository precisa ter. `criar` devolve um repositório novo e vazio a cada teste.
export function contratoRepositorio(nome: string, criar: () => Promise<PlanRepository>) {
  describe(`contrato do repositório de planos: ${nome}`, () => {
    let repo: PlanRepository

    beforeEach(async () => {
      repo = await criar()
    })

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

    it("cada gravação avança atualizadoEm, mesmo no mesmo instante ou com o plano adiante do relógio", async () => {
      const agora = Date.now()
      vi.useFakeTimers({ toFake: ["Date"], now: agora })
      onTestFinished(() => void vi.useRealTimers())
      const criado = await repo.criar("Futuro")
      const datas = [criado.atualizadoEm]
      datas.push((await repo.salvarSecao(criado.id, "capa", criado.capa)).atualizadoEm)
      vi.setSystemTime(agora - 1000)
      datas.push((await repo.salvarSecao(criado.id, "capa", criado.capa)).atualizadoEm)
      expect(datas.map((data) => Date.parse(data) - agora)).toEqual([0, 1, 2])
    })

    it("salva as avaliações do plano", async () => {
      const criado = await repo.criar("Padaria")
      await repo.salvarSecao(criado.id, "avaliacoes", { "capa.empresa": "Ótimo" })
      expect((await repo.obter(criado.id))?.avaliacoes).toEqual({ "capa.empresa": "Ótimo" })
    })

    it("rejeita seção inválida e plano inexistente", async () => {
      const criado = await repo.criar("Padaria")
      await expect(repo.salvarSecao(criado.id, "capa", { empresa: 42 })).rejects.toThrow()
      await expect(repo.salvarSecao("nao-existe", "capa", criado.capa)).rejects.toThrow(/não encontrado/)
    })

    it("seção inválida não grava nada", async () => {
      const criado = await repo.criar("Padaria")
      const fofa = { ...criado.fofa, forcas: ["Marca forte"] }
      await repo.salvarSecao(criado.id, "fofa", fofa)
      const antes = await repo.obter(criado.id)
      await expect(repo.salvarSecao(criado.id, "fofa", { ...fofa, forcas: "texto" })).rejects.toThrow()
      expect(await repo.obter(criado.id)).toEqual(antes)
      expect((await repo.obter(criado.id))?.fofa.forcas).toEqual(["Marca forte"])
    })

    it("lista planos com id, nome e atualizadoEm", async () => {
      const a = await repo.criar("A")
      const b = await repo.criar("B")
      const lista = await repo.listar()
      expect(lista.map((p) => p.id).sort()).toEqual([a.id, b.id].sort())
      expect(lista[0]).toEqual({ id: expect.any(String), nome: expect.any(String), atualizadoEm: expect.any(String) })
    })

    it("lista o plano pelo nome da empresa da capa, ou pelo nome de criação sem empresa", async () => {
      const comEmpresa = await repo.criar("Novo plano")
      await repo.salvarSecao(comEmpresa.id, "capa", { empresa: "  Jangada Robótica  ", cliente: "" })
      const semEmpresa = await repo.criar("Novo plano")
      const nomes = Object.fromEntries((await repo.listar()).map((p) => [p.id, p.nome]))
      expect(nomes[comEmpresa.id]).toBe("Jangada Robótica")
      expect(nomes[semEmpresa.id]).toBe("Novo plano")
    })

    it("lista do mais recente para o mais antigo", async () => {
      const a = await repo.criar("A")
      await repo.criar("B")
      await new Promise((r) => setTimeout(r, 20))
      await repo.salvarSecao(a.id, "capa", { ...a.capa, empresa: "A editado" })
      const lista = await repo.listar()
      expect(lista[0].id).toBe(a.id)
      const datas = lista.map((p) => p.atualizadoEm)
      expect(datas).toEqual([...datas].sort().reverse())
    })

    it("PATCHs concorrentes em seções diferentes do mesmo plano não perdem atualização", async () => {
      const criado = await repo.criar("A")
      await Promise.all([
        repo.salvarSecao(criado.id, "capa", { ...criado.capa, empresa: "Empresa" }),
        repo.salvarSecao(criado.id, "sumario", { ...criado.sumario, setor: "Setor" }),
      ])
      const lido = await repo.obter(criado.id)
      expect(lido?.capa.empresa).toBe("Empresa")
      expect(lido?.sumario.setor).toBe("Setor")
    })
  })
}
