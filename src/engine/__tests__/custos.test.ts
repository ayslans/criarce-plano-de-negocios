// @vitest-environment node
import { describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import { calcularCustosFixos } from "../custos"
import { calcularOutrosCustosVariaveis } from "../custos"
import { calcularPessoal } from "../encargos"
import { calcularFaturamento } from "../faturamento"
import { calcularInvestimento } from "../investimento"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

describe.each(CENARIOS)("custos fixos (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const f = financeiroDeCelulas(fixture)
  const r = calcularCustosFixos(f, calcularPessoal(f), calcularInvestimento(f))
  const valor = (nome: string) => r.itens.find((i) => i.nome === nome)?.valor

  it("total (CustoFixo!D62)", () => expect(r.total).toBeCloseTo(num("CustoFixo!D62"), 2))
  it("pro-labore (D10), depreciacao (D20) e mao de obra (D9)", () => {
    expect(valor("Retirada dos Sócios (Pró-Labore)")).toBeCloseTo(num("CustoFixo!D10"), 2)
    expect(valor("Depreciação Mensal")).toBeCloseTo(num("CustoFixo!D20"), 2)
    expect(valor("Mão-de-Obra + Encargos")).toBeCloseTo(num("CustoFixo!D9"), 2)
  })
  it("18 itens na ordem D9:D26", () => {
    expect(r.itens).toHaveLength(18)
    r.itens.forEach((item, i) => expect(item.valor).toBeCloseTo(num(`CustoFixo!D${9 + i}`), 2))
  })
})

describe.each(CENARIOS)("outros custos variaveis (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const f = financeiroDeCelulas(fixture)
  const r = calcularOutrosCustosVariaveis(f, calcularFaturamento(f).faturamento)

  it("comissoes (OutrosCVs!E22)", () => expect(r.comissoes).toBeCloseTo(num("OutrosCVs!E22"), 2))
  it("cartoes (OutrosCVs!E35)", () => expect(r.cartoes).toBeCloseTo(num("OutrosCVs!E35"), 2))
  it("outros (OutrosCVs!C54)", () => expect(r.outros).toBeCloseTo(num("OutrosCVs!C54"), 2))
  it("inadimplencia (DRE!E19 = OutrosCVs!B38 * receita)", () => expect(r.inadimplencia).toBeCloseTo(num("DRE!E19"), 2))
})

describe("custos (plano padrao)", () => {
  const f = planoPadrao("x").financeiro
  it("custos fixos zerados", () => {
    const r = calcularCustosFixos(f, calcularPessoal(f), calcularInvestimento(f))
    expect(r.total).toBe(0)
    expect(r.itens.every((i) => i.valor === 0)).toBe(true)
  })
  it("outros custos variaveis zerados", () => {
    expect(calcularOutrosCustosVariaveis(f, 0)).toEqual({ comissoes: 0, cartoes: 0, inadimplencia: 0, outros: 0 })
  })
})
