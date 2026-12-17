// @vitest-environment node
import { describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import { calcularFaturamento } from "../faturamento"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

describe.each(CENARIOS)("faturamento (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const r = calcularFaturamento(financeiroDeCelulas(fixture))

  it("faturamento total (Faturamento)", () => expect(r.faturamento).toBeCloseTo(num("Faturamento"), 2))
  it("CMV", () => expect(r.cmv).toBeCloseTo(num("CMV"), 2))
  it("CDS", () => expect(r.cds).toBeCloseTo(num("CDS"), 2))
  it("produtos e servicos (Faturamento!F9:F10)", () => {
    expect(r.produtos).toBeCloseTo(num("Faturamento!F9"), 2)
    expect(r.servicos).toBeCloseTo(num("Faturamento!F10"), 2)
  })
})

describe("faturamento (plano padrao)", () => {
  it("zera tudo", () => {
    expect(calcularFaturamento(planoPadrao("x").financeiro)).toEqual({ faturamento: 0, cmv: 0, cds: 0, produtos: 0, servicos: 0 })
  })
})

