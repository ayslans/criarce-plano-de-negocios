// @vitest-environment node
import { describe, expect, it } from "vitest"
import { financeiroSchema } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"
import { calcularFinanciamento, pmt } from "../financiamento"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

describe.each(CENARIOS)("financiamento (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const r = calcularFinanciamento(financeiroDeCelulas(fixture))

  it("IOF (C14), parcela (C17), total financiado (Financ.total) e parcela do DRE (E49 = Financ.Parcela)", () => {
    expect(r.iof).toBeCloseTo(num("Financiamento!C14"), 2)
    expect(r.parcela).toBeCloseTo(num("Financiamento!C17"), 2)
    expect(r.total).toBeCloseTo(num("Financ.total"), 2)
    expect(r.parcelaDre).toBeCloseTo(num("DRE!E49"), 2)
    expect(r.parcelaDre).toBeCloseTo(num("Financ.Parcela"), 2)
  })

  it("tabela de amortização, linhas 21 a 80 de C:F", () => {
    expect(r.tabela).toHaveLength(60)
    r.tabela.forEach((linha, i) => {
      const l = 21 + i
      expect(linha.mes).toBe(i + 1)
      expect(linha.juros).toBeCloseTo(num(`Financiamento!C${l}`), 2)
      expect(linha.amortizacao).toBeCloseTo(num(`Financiamento!D${l}`), 2)
      expect(linha.prestacao).toBeCloseTo(num(`Financiamento!E${l}`), 2)
      expect(linha.saldo).toBeCloseTo(num(`Financiamento!F${l}`), 2)
    })
  })

  it("parcelas mensais de 60 meses (Plan1!B8:BI8)", () => {
    expect(r.parcelasMensais).toHaveLength(60)
    r.parcelasMensais.forEach((parcela, i) => {
      const coluna = colunaPlan1(i)
      expect(parcela).toBeCloseTo(num(`Plan1!${coluna}8`), 2)
    })
  })

  it("parcelas de Fin 2, Fin 3 e Outros por mês (Plan1!B5, B6, B7)", () => {
    const { fin2, fin3, outros } = r.parcelasPorFinanciamento
    expect(fin2[0]).toBeCloseTo(num("Plan1!B5"), 2)
    expect(fin3[0]).toBeCloseTo(num("Plan1!B6"), 2)
    expect(outros[59]).toBeCloseTo(num("Plan1!BI7"), 2)
  })
})

/** Coluna de Plan1 do mês `i` (0 = B ... 59 = BI). */
function colunaPlan1(i: number): string {
  const n = i + 2
  return n <= 26 ? String.fromCharCode(64 + n) : `${String.fromCharCode(64 + Math.floor((n - 1) / 26))}${String.fromCharCode(65 + ((n - 1) % 26))}`
}

describe("pmt", () => {
  it("taxa 0 devolve vp / n, como o PMT do Excel", () => expect(pmt(0, 10, 1000)).toBe(100))
  it("prazo menor ou igual a 0 devolve 0", () => {
    expect(pmt(0.01, 0, 1000)).toBe(0)
    expect(pmt(0.01, -3, 1000)).toBe(0)
  })
  it("parcela positiva pela fórmula de Price", () => expect(pmt(0.0099, 21, 255250)).toBeCloseTo(13521.85, 2))
})

const plano = (financiamentos: unknown): Financeiro => financeiroSchema.parse({ financiamentos })

describe("financiamento degenerado", () => {
  const semNaN = (valores: number[]) => valores.forEach((v) => expect(Number.isFinite(v)).toBe(true))

  it("plano novo, tudo vazio: parcelas 0 e nenhum NaN", () => {
    const r = calcularFinanciamento(plano({}))
    expect([r.iof, r.parcela, r.total, r.parcelaDre]).toEqual([0, 0, 0, 0])
    semNaN([...r.parcelasMensais, ...r.tabela.flatMap((l) => Object.values(l))])
  })

  it("carência igual ao prazo: parcela 0 e tabela sem NaN", () => {
    const r = calcularFinanciamento(plano({ principal: { valor: 100000, carencia: 12, prazo: 12 } }))
    expect(r.parcela).toBe(0)
    semNaN(r.tabela.flatMap((l) => Object.values(l)))
    expect(r.tabela.every((l) => l.amortizacao === 0)).toBe(true)
  })

  it("carência maior que o prazo: parcela 0", () => {
    expect(calcularFinanciamento(plano({ principal: { valor: 100000, carencia: 18, prazo: 12 } })).parcela).toBe(0)
  })

  it("juros 0 segue o Excel: parcela = (valor + IOF + tarifas) / prazo efetivo", () => {
    const r = calcularFinanciamento(plano({ principal: { valor: 100000, carencia: 0, prazo: 10, juros: 0, iof: 0, tarifas: 0 } }))
    expect(r.parcela).toBe(10000)
    semNaN(r.tabela.flatMap((l) => Object.values(l)))
  })

  it("prazo 0 com valor informado: parcela 0", () => {
    expect(calcularFinanciamento(plano({ principal: { valor: 100000, prazo: 0 } })).parcela).toBe(0)
  })

  it("Fin 2 só conta enquanto o mês cabe no prazo; Outros vale em todos os 60 meses", () => {
    const r = calcularFinanciamento(plano({ fin2: { valor: 12000, prazo: 6, juros: 0 }, outros: { valor: 1, parcela: 50 } }))
    expect(r.parcelasMensais.slice(0, 6).every((p) => p === 2050)).toBe(true)
    expect(r.parcelasMensais.slice(6).every((p) => p === 50)).toBe(true)
  })
})
