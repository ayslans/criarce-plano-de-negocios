// @vitest-environment node
import { describe, expect, it } from "vitest"
import { financeiroSchema } from "@/features/financeiro/schema"
import { planoPadrao } from "@/features/plano/schema"
import { calcularPlano } from "../index"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { planoDeCelulas } from "./helpers/plano-de-celulas"

/** Percorre o objeto inteiro e devolve o caminho de todo número que não é finito. */
function naoFinitos(valor: unknown, caminho = "$"): string[] {
  if (typeof valor === "number") return Number.isFinite(valor) ? [] : [`${caminho}=${valor}`]
  if (Array.isArray(valor)) return valor.flatMap((v, i) => naoFinitos(v, `${caminho}[${i}]`))
  if (valor && typeof valor === "object") return Object.entries(valor).flatMap(([k, v]) => naoFinitos(v, `${caminho}.${k}`))
  return []
}

describe.each(CENARIOS)("calcularPlano (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const r = calcularPlano(planoDeCelulas(fixture))

  it("resultado líquido do DRE (DRE!E55) e VPL (Indicadores!F57)", () => {
    expect(r.dre.resultadoLiquido).toBeCloseTo(num("DRE!E55"), 2)
    expect(r.indicadores.vpl).toBeCloseTo(num("Indicadores!F57"), 2)
  })

  it("expõe todos os módulos do motor", () => {
    expect(Object.keys(r).sort()).toEqual(
      ["custosFixos", "dre", "faturamento", "financiamento", "indicadores", "investimento", "outrosCV", "pessoal", "sazonalidade", "tributos"],
    )
  })

  it("o investimento total é o mesmo na fachada, no DRE de sazonalidade e nos indicadores", () => {
    expect(r.investimento.investimentoTotal).toBeCloseTo(num("Indicadores!C11"), 2)
    expect(r.indicadores.investimentoTotal).toBeCloseTo(r.investimento.investimentoTotal, 6)
    expect(r.sazonalidade.anos[0][0].rentabilidade).not.toBe(NaN)
  })

  it("nenhum número do resultado é NaN ou infinito", () => expect(naoFinitos(r)).toEqual([]))
})

describe("calcularPlano, casos de borda", () => {
  it("plano novo e vazio: sem NaN nem infinito, razões null", () => {
    const r = calcularPlano(planoPadrao("x"))
    expect(naoFinitos(r)).toEqual([])
    expect(r.indicadores.pontoEquilibrio.operacionalMensal).toBeNull()
    expect(r.indicadores.rotacaoEstoque).toBeNull()
    expect(r.indicadores.lucratividadeMedia).toBeNull()
    expect(r.indicadores.grauEndividamento).toBeNull()
    expect(r.indicadores.tir).toBeNull()
    expect(r.indicadores.paybackOperacional).toBe("Superior a 60 meses")
  })

  it("capital de giro pelo saldo do balanço usa os totais do DRE no investimento total", () => {
    const plano = planoDeCelulas(carregarFixture("simples-servicos"))
    const ciclo = calcularPlano(plano)
    const saldo = calcularPlano({ ...plano, financeiro: { ...plano.financeiro, indicadores: { ...plano.financeiro.indicadores, capitalGiro: "SALDO_BALANCO" } } })
    expect(saldo.investimento.capitalGiro).toBeCloseTo(ciclo.indicadores.saldoBalanco, 2)
    expect(saldo.indicadores.capitalGiro).toBeCloseTo(saldo.investimento.capitalGiro, 6)
    expect(saldo.indicadores.investimentoTotal).toBeCloseTo(saldo.investimento.investimentoTotal, 6)
    expect(saldo.sazonalidade.anos[0][0].rentabilidade).toBeCloseTo(
      saldo.sazonalidade.anos[0][0].resultadoLiquido / saldo.investimento.investimentoTotal, 6,
    )
  })

  it("leva o ano-calendário de cada mês dos tributos à projeção", () => {
    // Software sem folha, RBT12 = 4800000, 6ª faixa do Anexo V: 400000 x 30,5% - 540000 / 12 = 77000 por mês;
    // em 2027 e 2028, com 30,4%, 76600. Início em outubro de 2026: 3 meses de 2026, 24 de 2027 e 2028, 33 a partir de 2029.
    const padrao = planoPadrao("x")
    const financeiro = financeiroSchema.parse({
      dataInicio: "2026-10-01",
      faturamento: { servicos: [{ descricao: "Software", quantidade: 1, custoUnitario: 0, preco: 400000 }] },
      regimeTributario: {
        tipo: "SIMPLES",
        atividades: [{
          atividade: "elaboração de programas de computadores, inclusive jogos eletrônicos, desde que desenvolvidos em estabelecimento do optante",
          receitaMensal: 400000,
        }],
      },
    })
    const r = calcularPlano({ ...padrao, financeiro })
    const meses = r.sazonalidade.anos.flat()
    const porMes = <T>(em2026: T, em2027e2028: T, depois: T) => [
      ...Array<T>(3).fill(em2026), ...Array<T>(24).fill(em2027e2028), ...Array<T>(33).fill(depois),
    ]
    expect(r.tributos.federaisPorMes).toEqual(porMes(77000, 76600, 77000).map((v) => expect.closeTo(v, 2)))
    // O custo variável sobre a receita cai 400 / 400000 = 0,1 ponto só nos meses de 2027 e 2028.
    const percentual = meses.map((m) => m.custosVariaveis / m.receita)
    expect(percentual.map((p) => p - percentual[0])).toEqual(porMes(0, -0.001, 0).map((v) => expect.closeTo(v, 8)))
  })

  it.each(["2025-13-45", "2025-02-30", "0000-00-00", "2025-00-10"])("data de início impossível (%s) não lança", (dataInicio) => {
    const plano = planoDeCelulas(carregarFixture("simples-servicos"))
    const r = calcularPlano({ ...plano, financeiro: { ...plano.financeiro, dataInicio } })
    expect(r.sazonalidade.anos[0][0].data).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(naoFinitos(r)).toEqual([])
  })
})
