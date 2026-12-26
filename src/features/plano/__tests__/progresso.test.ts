import { describe, expect, it } from "vitest"
import { calcularProgresso } from "@/features/plano/progresso"
import { planoPadrao } from "@/features/plano/schema"
import { planoDeExemplo } from "@/features/prototipo/plano-exemplo"

describe("calcularProgresso", () => {
  it("plano novo tem progresso zero, e o Relatório, sem nada a preencher, fica fora", () => {
    expect(calcularProgresso(planoPadrao("A"))).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 })
  })

  it("conta a fração de telas com algum campo preenchido", () => {
    const plano = planoPadrao("A")
    plano.capa.empresa = "Padaria"
    plano.financeiro.custosFixos.aluguel = 1000
    const progresso = calcularProgresso(plano)
    expect(progresso[1]).toBe(50)
    expect(progresso[5]).toBe(14)
    expect(progresso[2]).toBe(0)
  })

  it("DRE e indicadores e Relatório não entram no cálculo: parâmetros alterados não mudam o progresso", () => {
    const plano = planoPadrao("A")
    plano.financeiro.indicadores.tma = 0.2
    expect(calcularProgresso(plano)).toEqual({ 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 })
  })

  it("a etapa 5 chega a 100% com as sete telas de entrada preenchidas", () => {
    const plano = planoPadrao("A")
    const f = plano.financeiro
    f.investimentoFixo.outros.itens = [{ descricao: "Item", valor: 1, taxaDepreciacao: 0 }]
    f.faturamento.produtos = [{ descricao: "P", quantidade: 1, custoUnitario: 1, preco: 2 }]
    f.maoDeObra.funcionarios = [{ cargo: "F", quantidade: 1, salario: 1 }]
    f.custosFixos.aluguel = 1
    f.regimeTributario = { ...f.regimeTributario, tipo: "MEI" } as never
    f.financiamentos.principal.valor = 1
    f.sazonalidade.anos[0].variacaoCustoFixo = 0.1
    expect(calcularProgresso(plano)[5]).toBe(100)
  })

  it("um plano com todas as partes preenchidas chega a 100% em todas as etapas", () => {
    const plano = planoDeExemplo("caio")
    plano.financeiro.sazonalidade.anos[0].variacaoCustoFixo = 0.1
    expect(calcularProgresso(plano)).toEqual({ 1: 100, 2: 100, 3: 100, 4: 100, 5: 100 })
  })
})
