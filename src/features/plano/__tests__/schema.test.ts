import { describe, expect, it } from "vitest"
import { ATIVIDADES_SIMPLES } from "@/features/financeiro/schema"
import { businessPlanSchema, planoPadrao, secaoSchemas } from "../schema"

describe("planoPadrao", () => {
  it("é válido contra businessPlanSchema", () => {
    expect(() => businessPlanSchema.parse(planoPadrao("X"))).not.toThrow()
  })

  it("usa o nome informado e datas ISO", () => {
    const plano = planoPadrao("Padaria")
    expect(plano.nome).toBe("Padaria")
    expect(plano.criadoEm).toBe(plano.atualizadoEm)
    expect(plano.id.length).toBeGreaterThan(0)
  })

  it("traz 5 anos de 12 meses de sazonalidade", () => {
    const { anos } = planoPadrao("X").financeiro.sazonalidade
    expect(anos).toHaveLength(5)
    anos.forEach((ano) => {
      expect(ano.indice).toHaveLength(12)
      expect(ano.estagio).toHaveLength(12)
    })
  })

  it("aplica os padrões da planilha", () => {
    const { financeiro: f } = planoPadrao("X")
    expect(f.sazonalidade.anos[0].indice).toEqual([0.5, 0.6, 0.7, 0.8, 0.9, 1, 0.7, 0.8, 0.9, 1, 1.1, 1.2])
    expect(f.sazonalidade.anos[1].estagio.every((e) => e === 1)).toBe(true)
    expect(f.maoDeObra.aliquotaInssProLabore).toBe(0.11)
    expect(f.maoDeObra.aliquotaEncargos).toBeNull()
    expect(f.outrosCustosVariaveis.inadimplencia).toBe(0.015)
    expect(f.financiamentos.principal.juros).toBe(0.0079)
    expect(f.financiamentos.principal.iof).toBe(0.015)
    expect(f.indicadores.diasUteis).toBe(25)
    expect(f.indicadores.tma).toBe(0.1135)
    expect(f.indicadores.lucroDesejado).toBe(0)
    expect(f.indicadores.acrescimoPreco).toBe(0.1)
    expect(f.indicadores.descontoPolitica).toBe(0.1)
  })

  it("gera ids distintos", () => {
    expect(planoPadrao("A").id).not.toBe(planoPadrao("A").id)
  })
})

describe("financeiroSchema", () => {
  const financeiro = () => planoPadrao("X").financeiro

  it("rejeita atividade fora da lista da planilha", () => {
    const regimeTributario = { tipo: "SIMPLES", atividades: [{ atividade: "Padaria artesanal", receitaMensal: 100 }] }
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: { ...financeiro(), regimeTributario } }).success).toBe(false)
  })

  it("aceita SIMPLES com atividades de anexos diferentes", () => {
    const regimeTributario = {
      tipo: "SIMPLES",
      atividades: [
        { atividade: ATIVIDADES_SIMPLES[0], receitaMensal: 59400 },
        { atividade: "serviços de instalação, manutenção e reparação de máquinas de escritório e de informática", receitaMensal: 20240 },
      ],
    }
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: { ...financeiro(), regimeTributario } }).success).toBe(true)
  })

  it("lista de atividades tem as 32 entradas de Aliquotas!O3:O34", () => {
    expect(ATIVIDADES_SIMPLES).toHaveLength(32)
    expect(ATIVIDADES_SIMPLES).toContain("Ramo Vetado ao SuperSimples")
  })

  it("usa a data local em dataInicio", () => {
    const d = new Date()
    const esperado = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    expect(planoPadrao("X").financeiro.dataInicio).toBe(esperado)
  })
  it.each(["MEI", "PRESUMIDO", "REAL"] as const)("aceita regime %s sem anexo", (tipo) => {
    const r = businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: { ...financeiro(), regimeTributario: { tipo } } })
    expect(r.success).toBe(true)
  })

  it("rejeita tipo de regime desconhecido", () => {
    const r = businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: { ...financeiro(), regimeTributario: { tipo: "LALUR" } } })
    expect(r.success).toBe(false)
  })

  it("rejeita valor monetário negativo em investimentoFixo", () => {
    const f = financeiro()
    f.investimentoFixo.maquinas.itens = [{ descricao: "Torno", valor: -1 }]
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: f }).success).toBe(false)
  })

  it("rejeita percentual fora de 0 a 1 em comissão", () => {
    const f = financeiro()
    f.outrosCustosVariaveis.comissoes = [{ descricao: "Vendedor", percentualFaturamento: 1.5, percentualComissao: 0.02 }]
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: f }).success).toBe(false)
  })

  it("rejeita sazonalidade com menos de 12 meses", () => {
    const f = financeiro()
    f.sazonalidade.anos[0].indice = [1, 1]
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: f }).success).toBe(false)
  })

  it("aceita estágio NA e rejeita variação de custo fixo abaixo de -1", () => {
    const f = financeiro()
    f.sazonalidade.anos[0].estagio[0] = "NA"
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: f }).success).toBe(true)
    f.sazonalidade.anos[0].variacaoCustoFixo = -1.5
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: f }).success).toBe(false)
  })

  it("rejeita data de início fora do formato ISO", () => {
    const f = { ...financeiro(), dataInicio: "01/03/2027" }
    expect(businessPlanSchema.safeParse({ ...planoPadrao("X"), financeiro: f }).success).toBe(false)
  })

  it("completa campos ausentes com padrões (plano antigo)", () => {
    const resto: Record<string, unknown> = { ...planoPadrao("X") }
    delete resto.financeiro
    const r = businessPlanSchema.parse(resto)
    expect(r.financeiro.indicadores.diasUteis).toBe(25)
  })
})

describe("secaoSchemas", () => {
  it("cobre todas as seções do plano", () => {
    expect(Object.keys(secaoSchemas).sort()).toEqual(
      ["capa", "financeiro", "fofa", "marketing", "mercado", "operacional", "parecer", "sumario"],
    )
  })

  it("valida fofa", () => {
    expect(() => secaoSchemas.fofa.parse({ forcas: [], fraquezas: [], oportunidades: [], ameacas: [] })).not.toThrow()
    expect(secaoSchemas.fofa.safeParse({ forcas: [1] }).success).toBe(false)
  })

  it("cada seção aceita o recorte do plano padrão", () => {
    const plano = planoPadrao("X")
    for (const [secao, schema] of Object.entries(secaoSchemas)) {
      expect(schema.safeParse(plano[secao as keyof typeof plano]).success).toBe(true)
    }
  })
})


