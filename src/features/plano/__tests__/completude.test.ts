import { describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import { verificarCompletude } from "@/features/plano/completude"
import type { BusinessPlan } from "@/types/business-plan"

const item = { descricao: "Item", valor: 100 }
const venda = { descricao: "Produto", quantidade: 10, custoUnitario: 5, preco: 10 }

export const planoCompleto = (): BusinessPlan => {
  const base = planoPadrao("Completo")
  return {
    ...base,
    sumario: { ...base.sumario, resumoNegocio: "Loja de bairro" },
    financeiro: {
      ...base.financeiro,
      investimentoFixo: {
        ...base.financeiro.investimentoFixo,
        maquinas: { ...base.financeiro.investimentoFixo.maquinas, itens: [item] },
      },
      faturamento: { ...base.financeiro.faturamento, produtos: [venda] },
      custosFixos: { ...base.financeiro.custosFixos, aluguel: 800 },
    },
  }
}

const codigos = (plano: BusinessPlan) => verificarCompletude(plano).map((p) => p.codigo)

describe("verificarCompletude", () => {
  it("plano novo lista Sumário (T1.02) e Investimentos (T5.01)", () => {
    const pendencias = verificarCompletude(planoPadrao("x"))
    expect(codigos(planoPadrao("x"))).toEqual(expect.arrayContaining(["T1.02", "T5.01"]))
    expect(pendencias.find((p) => p.codigo === "T1.02")).toMatchObject({ tela: "Sumário", pendencias: ["Resumo do negócio"] })
  })

  it("plano com obrigatórios e uma linha em investimento, faturamento e custos não tem pendência", () => {
    expect(verificarCompletude(planoCompleto())).toEqual([])
  })

  it("resumo só com espaços continua pendente", () => {
    const plano = planoCompleto()
    plano.sumario.resumoNegocio = "   "
    expect(codigos(plano)).toEqual(["T1.02"])
  })

  it.each([
    ["investimento", "T5.01", (p: BusinessPlan) => { p.financeiro.investimentoFixo.maquinas.itens = [] }],
    ["faturamento", "T5.03", (p: BusinessPlan) => { p.financeiro.faturamento.produtos = [] }],
    ["custos", "T5.05", (p: BusinessPlan) => { p.financeiro.custosFixos.aluguel = 0 }],
  ])("tabela de %s sem linha gera %s", (_nome, codigo, esvaziar) => {
    const plano = planoCompleto()
    esvaziar(plano)
    expect(codigos(plano)).toEqual([codigo])
  })

  it("serviço conta como linha de faturamento e item em outros conta como custo", () => {
    const plano = planoCompleto()
    plano.financeiro.faturamento.produtos = []
    plano.financeiro.faturamento.servicos = [venda]
    plano.financeiro.custosFixos.aluguel = 0
    plano.financeiro.custosFixos.outros = [item]
    expect(verificarCompletude(plano)).toEqual([])
  })
})
