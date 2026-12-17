// @vitest-environment node
import { describe, expect, it } from "vitest"
import { CENARIOS, carregarFixture, celulas, type NomeCenario } from "./helpers/celulas"

const REGIME_ESPERADO: Record<NomeCenario, string> = {
  "simples-servicos": "Esimples",
  "presumido-industria": "Epresumido",
  "mei-comercio": "EEI",
}

describe.each(CENARIOS)("fixture golden %s", (cenario) => {
  const fixture = carregarFixture(cenario)
  const c = celulas(fixture)

  it("carrega com o nome do cenário", () => expect(fixture.cenario).toBe(cenario))
  it("tem receita positiva", () => expect(c.num("DRE!E10")).toBeGreaterThan(0))
  it("tem resultado líquido finito", () => expect(Number.isFinite(c.num("DRE!E55"))).toBe(true))
  it("seleciona o regime do cenário", () => expect(c.texto(REGIME_ESPERADO[cenario])).toBe("V"))
})

describe("celulas", () => {
  const c = celulas({ cenario: "teste", entradas: {}, saidas: { "A!A1": null, "A!A2": "#DIV/0!", "A!A3": 2.5 } })

  it("célula vazia vale 0 em num", () => expect(c.num("A!A1")).toBe(0))
  it("lança erro para referência ausente", () => expect(() => c.num("A!Z9")).toThrow(/ausente/))
  it("preserva o texto do erro do Excel", () => expect(c.texto("A!A2")).toBe("#DIV/0!"))
  it("devolve o valor bruto", () => expect(c.bruto("A!A3")).toBe(2.5))
})
