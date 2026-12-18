// @vitest-environment node
import { describe, expect, it } from "vitest"
import { type Cenario, calcularPlano } from "../index"
import { tir, vpl } from "../indicadores"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { planoDeCelulas } from "./helpers/plano-de-celulas"

describe("vpl (NPV do Excel: primeiro fluxo descontado um período)", () => {
  it("desconta o primeiro fluxo um período", () => {
    expect(vpl(0.1, [110])).toBeCloseTo(100, 6)
    expect(vpl(0.1, [-100, 121])).toBeCloseTo(-100 / 1.1 + 121 / 1.21, 6)
  })
  it("taxa zero soma os fluxos", () => expect(vpl(0, [-10, 5, 7])).toBeCloseTo(2, 6))
})

describe("tir (IRR do Excel)", () => {
  it("encontra a taxa que zera o valor presente", () => {
    expect(tir([-100, 110])).toBeCloseTo(0.1, 6)
    expect(tir([-1000, 300, 400, 500, 600])).toBeCloseTo(0.2488, 3)
  })
  it("aceita taxa negativa", () => expect(tir([-100, 50, 20])).toBeCloseTo(-0.2, 1))
  it("sem troca de sinal ou sem raiz vira null", () => {
    expect(tir([-100, -50])).toBeNull()
    expect(tir([100, 50])).toBeNull()
    expect(tir([0, 0, 0])).toBeNull()
    expect(tir([])).toBeNull()
  })
  it("chute ruim cai na bisseção e ainda converge", () => expect(tir([-100, 110], 50)).toBeCloseTo(0.1, 6))
})

describe.each(CENARIOS)("indicadores (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num, bruto } = celulas(fixture)
  const { indicadores: i } = calcularPlano(planoDeCelulas(fixture))
  const confere = (valor: number | null, ref: string) => {
    const esperado = bruto(ref)
    return typeof esperado === "number" ? expect(valor, ref).toBeCloseTo(esperado, 2) : expect(valor, ref).toBeNull()
  }
  const conferePayback = (valor: number | string, ref: string) => {
    const esperado = bruto(ref)
    return typeof esperado === "number" ? expect(valor, ref).toBeCloseTo(esperado, 2) : expect(valor, ref).toBe(esperado)
  }

  it("investimento e capital de giro (C9:C14)", () => {
    expect(i.investimento).toBeCloseTo(num("Indicadores!C9"), 2)
    expect(i.capitalGiro).toBeCloseTo(num("Indicadores!C10"), 2)
    expect(i.investimentoTotal).toBeCloseTo(num("Indicadores!C11"), 2)
    expect(i.financiamento).toBeCloseTo(num("Indicadores!C13"), 2)
    expect(i.capitalProprio).toBeCloseTo(num("Indicadores!C14"), 2)
  })

  it("ponto de equilíbrio (C20, C21, C24, C25, C29, C30)", () => {
    const p = i.pontoEquilibrio
    confere(p.operacionalMensal, "Indicadores!C20")
    confere(p.operacionalDiario, "Indicadores!C21")
    confere(p.financeiroMensal, "Indicadores!C24")
    confere(p.financeiroDiario, "Indicadores!C25")
    confere(p.economicoMensal, "Indicadores!C29")
    confere(p.economicoDiario, "Indicadores!C30")
  })

  it("necessidade de capital de giro (F40, F41) e rotação do estoque (C41)", () => {
    expect(i.cicloFinanceiro).toBeCloseTo(num("Indicadores!F40"), 2)
    expect(i.saldoBalanco).toBeCloseTo(num("Indicadores!F41"), 2)
    confere(i.rotacaoEstoque, "Indicadores!C41")
  })

  it("lucratividade, rentabilidade e grau de endividamento (F47, C51, C52, C55)", () => {
    confere(i.lucratividadeMedia, "Indicadores!F47")
    confere(i.rentabilidadeMedia, "Indicadores!C51")
    confere(i.rentabilidade60Meses, "Indicadores!C52")
    confere(i.grauEndividamento, "Indicadores!C55")
  })

  it("prazo de retorno (F51, F52)", () => {
    conferePayback(i.paybackOperacional, "Indicadores!F51")
    conferePayback(i.paybackFinal, "Indicadores!F52")
  })

  it("TMA, TIR e VPL (F55, F56, F57)", () => {
    expect(i.tma).toBeCloseTo(num("Indicadores!F55"), 6)
    const esperado = bruto("Indicadores!F56")
    if (typeof esperado === "number") expect(i.tir).toBeCloseTo(esperado, 2)
    else expect(i.tir).toBeNull()
    expect(i.vpl).toBeCloseTo(num("Indicadores!F57"), 2)
  })

  it("realização do previsto (J20:M28)", () => {
    const colunas = ["J", "K", "L", "M"]
    expect(i.realizacao).toHaveLength(4)
    colunas.forEach((c, k) => {
      const r = i.realizacao[k]
      expect(r.receita, `${c}20`).toBeCloseTo(num(`Indicadores!${c}20`), 2)
      expect(r.custoVariavel, `${c}21`).toBeCloseTo(num(`Indicadores!${c}21`), 2)
      expect(r.custoFixo, `${c}22`).toBeCloseTo(num(`Indicadores!${c}22`), 2)
      expect(r.custoTotal, `${c}23`).toBeCloseTo(num(`Indicadores!${c}23`), 2)
      expect(r.resultadoOperacional, `${c}24`).toBeCloseTo(num(`Indicadores!${c}24`), 2)
      expect(r.investimentos, `${c}25`).toBeCloseTo(num(`Indicadores!${c}25`), 2)
      expect(r.resultado, `${c}26`).toBeCloseTo(num(`Indicadores!${c}26`), 2)
      confere(r.lucratividade, `Indicadores!${c}27`)
      confere(r.rentabilidade, `Indicadores!${c}28`)
    })
  })

  describe("cenários", () => {
    const linhas = (c: Cenario, ref: (n: number) => string, nomes: [keyof Cenario, number][]) =>
      nomes.forEach(([campo, linha]) => expect(c[campo], ref(linha)).toBeCloseTo(num(ref(linha)), 2))
    const campos: [keyof Cenario, number][] = [
      ["receita", 0], ["custoVariavel", 1], ["custoFixo", 2], ["resultadoOperacional", 3], ["investimentos", 4], ["resultadoFinal", 5],
    ]
    const em = (base: number) => campos.map(([campo, d]): [keyof Cenario, number] => [campo, base + d])

    it("acréscimo no preço (C63:C68)", () => linhas(i.cenarios.acrescimoPreco, (n) => `Indicadores!C${n}`, em(63)))
    it("acréscimo nas vendas (F63:F68)", () => linhas(i.cenarios.acrescimoVendas, (n) => `Indicadores!F${n}`, em(63)))
    it("redução no custo da mercadoria (C72:C77)", () => linhas(i.cenarios.reducaoCustoMercadoria, (n) => `Indicadores!C${n}`, em(72)))
    it("redução no custo fixo (F72:F77)", () => linhas(i.cenarios.reducaoCustoFixo, (n) => `Indicadores!F${n}`, em(72)))
    it("política de descontos (C81:C86)", () => linhas(i.cenarios.descontos, (n) => `Indicadores!C${n}`, em(81)))
  })
})
