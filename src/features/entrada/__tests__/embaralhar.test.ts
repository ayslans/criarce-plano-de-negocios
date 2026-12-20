import { describe, expect, it } from "vitest"
import { embaralharPortfolio } from "@/features/entrada/embaralhar"
import { STARTUPS_PORTFOLIO } from "@/features/entrada/startups-portfolio"

const sequencia = (valores: number[]) => {
  let i = 0
  return () => valores[i++ % valores.length]
}

describe("embaralharPortfolio", () => {
  it("devolve todas as startups uma única vez, sem alterar a lista original", () => {
    const original = [...STARTUPS_PORTFOLIO]
    const embaralhada = embaralharPortfolio(STARTUPS_PORTFOLIO, sequencia([0.13, 0.77, 0.42, 0.91, 0.05]))
    expect(embaralhada).toHaveLength(STARTUPS_PORTFOLIO.length)
    expect(new Set(embaralhada.map((s) => s.nome))).toEqual(new Set(STARTUPS_PORTFOLIO.map((s) => s.nome)))
    expect(STARTUPS_PORTFOLIO).toEqual(original)
  })

  it("segue Fisher-Yates: aleatório sempre 0.999 mantém a ordem", () => {
    const itens = [{ segmento: "A" }, { segmento: "B" }, { segmento: "C" }]
    expect(embaralharPortfolio(itens, () => 0.999)).toEqual(itens)
  })

  it("não deixa a emenda do fluxo entre duas startups do mesmo segmento", () => {
    const itens = [{ id: 1, segmento: "HEALTHTECH" }, { id: 2, segmento: "EDTECH" }, { id: 3, segmento: "HEALTHTECH" }]
    const resultado = embaralharPortfolio(itens, () => 0.999)
    expect(resultado[0].segmento).not.toBe(resultado[resultado.length - 1].segmento)
    expect(resultado.map((s) => s.id).sort()).toEqual([1, 2, 3])
  })

  it("aceita listas vazias e de um item", () => {
    expect(embaralharPortfolio([])).toEqual([])
    expect(embaralharPortfolio([{ segmento: "A" }])).toEqual([{ segmento: "A" }])
  })
})
