// @vitest-environment node
import { describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import { calcularInvestimento } from "../investimento"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

describe.each(CENARIOS)("investimento (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const f = financeiroDeCelulas(fixture)
  const r = calcularInvestimento(f)

  it("total do investimento fixo (InvestFixo!D61)", () => expect(r.totalFixo).toBeCloseTo(num("InvestFixo!D61"), 2))
  it("depreciacao mensal (InvestFixo!E61)", () => expect(r.depreciacaoMensal).toBeCloseTo(num("InvestFixo!E61"), 2))
  it("estoque inicial (PrazosEstoques!C25)", () => expect(r.estoqueInicial).toBeCloseTo(num("PrazosEstoques!C25"), 2))
  it("investimento total com capital de giro (InvestimentoTotal)", () =>
    expect(r.investimentoTotal).toBeCloseTo(num("InvestimentoTotal"), 2))
  it("capital de giro (Indicadores!C10)", () => expect(r.capitalGiro).toBeCloseTo(num("Indicadores!C10"), 2))
  it("depreciacao do custo fixo (CustoFixo!D20)", () => expect(r.depreciacaoCustoFixo).toBeCloseTo(num("CustoFixo!D20"), 2))
})

describe("investimento (casos sinteticos)", () => {
  it("plano padrao zera tudo", () => {
    const r = calcularInvestimento(planoPadrao("x").financeiro)
    expect(Object.values(r).every((v) => v === 0)).toBe(true)
  })

  it("saldo do balanco usa custos informados (Indicadores!F41)", () => {
    const f = planoPadrao("x").financeiro
    f.indicadores.capitalGiro = "SALDO_BALANCO"
    f.faturamento.produtos = [{ descricao: "", quantidade: 10, custoUnitario: 0, preco: 100 }]
    f.prazosEstoques = { ...f.prazosEstoques, percentualPrazoVenda: 50, percentualPrazoCompra: 40, estoqueInicial: 1000 }
    // F41 = max(0, E12 + C25 - (E14 + E26) * C17/100) = 500 + 1000 - (300 + 200) * 0,4
    const r = calcularInvestimento(f, { custosVariaveis: 300, custosFixos: 200 })
    expect(r.capitalGiro).toBeCloseTo(1300, 2)
  })

  it("capital de giro negativo vira zero", () => {
    const f = planoPadrao("x").financeiro
    f.faturamento.produtos = [{ descricao: "", quantidade: 10, custoUnitario: 0, preco: 100 }]
    f.prazosEstoques = { ...f.prazosEstoques, percentualPrazoCompra: 100, diasPrazoCompra: 90 }
    expect(calcularInvestimento(f).capitalGiro).toBe(0)
  })
})
