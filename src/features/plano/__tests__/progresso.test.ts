import { describe, expect, it } from "vitest"
import { calcularProgresso } from "@/features/plano/progresso"
import { planoPadrao } from "@/features/plano/schema"

describe("calcularProgresso", () => {
  it("plano novo tem progresso zero em todas as etapas", () => {
    expect(calcularProgresso(planoPadrao("A"))).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 })
  })

  it("conta a fração de telas com algum campo preenchido", () => {
    const plano = planoPadrao("A")
    plano.capa.empresa = "Padaria"
    plano.financeiro.custosFixos.aluguel = 1000
    const progresso = calcularProgresso(plano)
    expect(progresso[1]).toBe(50)
    expect(progresso[5]).toBe(13)
    expect(progresso[2]).toBe(0)
  })
})
