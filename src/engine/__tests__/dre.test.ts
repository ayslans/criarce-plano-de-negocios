// @vitest-environment node
import { describe, expect, it } from "vitest"
import { financeiroSchema } from "@/features/financeiro/schema"
import type { Financeiro } from "@/types/business-plan"
import { calcularCustosFixos, calcularOutrosCustosVariaveis } from "../custos"
import { calcularDre, type LinhaDre } from "../dre"
import { calcularPessoal } from "../encargos"
import { calcularFaturamento } from "../faturamento"
import { calcularFinanciamento } from "../financiamento"
import { calcularInvestimento } from "../investimento"
import { calcularTributos } from "../tributos"
import { CENARIOS, carregarFixture, celulas } from "./helpers/celulas"
import { financeiroDeCelulas } from "./helpers/financeiro-de-celulas"

/** Encadeia os módulos do motor como a planilha encadeia as abas. */
function dreDe(f: Financeiro) {
  const fat = calcularFaturamento(f)
  const pessoal = calcularPessoal(f)
  const custosFixos = calcularCustosFixos(f, pessoal, calcularInvestimento(f))
  const { parcelaDre } = calcularFinanciamento(f)
  const tributos = calcularTributos(f, {
    faturamento: fat.faturamento,
    vendasProdutos: fat.produtos,
    cmv: fat.cmv,
    cds: fat.cds,
    folha: pessoal.folha,
    proLabore: pessoal.proLaboreComInss,
    custosFixos: custosFixos.total,
    parcelaFinanciamento: parcelaDre,
  })
  return calcularDre({
    faturamento: fat.faturamento,
    cmv: fat.cmv,
    cds: fat.cds,
    prazos: f.prazosEstoques,
    tributos,
    outrosCV: calcularOutrosCustosVariaveis(f, fat.faturamento),
    custosFixos,
    parcelaFinanciamento: parcelaDre,
  })
}

const achatar = (linhas: LinhaDre[]): LinhaDre[] => linhas.flatMap((l) => [l, ...achatar(l.filhos ?? [])])

describe.each(CENARIOS)("DRE (%s)", (cenario) => {
  const fixture = carregarFixture(cenario)
  const { num } = celulas(fixture)
  const dre = dreDe(financeiroDeCelulas(fixture))
  const linha = (id: string) => {
    const achada = achatar(dre.linhas).find((l) => l.id === id)
    if (!achada) throw new Error(`Linha ${id} ausente`)
    return achada
  }

  it.each([
    ["receita", "E10"], ["vendas-vista", "E11"], ["vendas-prazo", "E12"],
    ["custos-variaveis", "E14"], ["custo-mercadoria-servico", "E15"],
    ["inadimplencia", "E19"], ["comissoes", "E20"], ["cartoes", "E21"], ["outros-cv", "E22"],
    ["margem", "E24"], ["custos-fixos", "E26"], ["resultado-operacional", "E46"],
    ["investimentos", "E48"], ["irpj-csll", "E51"], ["resultado-liquido", "E55"],
    ["impostos-federais", "E16"], ["icms", "E17"], ["iss", "E18"], ["irpj", "E52"], ["csll", "E53"],
  ])("%s = DRE!%s", (id, ref) => {
    expect(linha(id).valor).toBeCloseTo(num(`DRE!${ref}`), 2)
  })

  it("percentuais F14 e F24 e F55", () => {
    expect(dre.percentualCustosVariaveis).toBeCloseTo(num("DRE!F14"), 6)
    expect(linha("margem").percentual).toBeCloseTo(num("DRE!F24"), 6)
    expect(linha("resultado-liquido").percentual).toBeCloseTo(num("DRE!F55"), 6)
  })

  it("custos fixos listam os 18 itens de CustoFixo!D9:D26", () => {
    const filhos = linha("custos-fixos").filhos ?? []
    expect(filhos).toHaveLength(18)
    filhos.forEach((item, i) => expect(item.valor).toBeCloseTo(num(`DRE!E${27 + i}`), 2))
  })

  it("expõe os totais no resultado", () => {
    expect(dre.receita).toBeCloseTo(num("DRE!E10"), 2)
    expect(dre.resultadoLiquido).toBeCloseTo(num("DRE!E55"), 2)
    expect(dre.linhas.map((l) => l.id)).toEqual([
      "receita", "custos-variaveis", "margem", "custos-fixos",
      "resultado-operacional", "investimentos", "irpj-csll", "resultado-liquido",
    ])
  })
})

describe("DRE com faturamento zero", () => {
  const f = financeiroSchema.parse({})
  const dre = dreDe(f)
  const todas = achatar(dre.linhas)

  it("todos os percentuais são null", () => {
    expect(dre.percentualCustosVariaveis).toBeNull()
    todas.forEach((l) => expect(l.percentual, l.id).toBeNull())
  })

  it("nenhum valor é NaN ou infinito", () => {
    todas.forEach((l) => expect(Number.isFinite(l.valor), l.id).toBe(true))
    expect(Number.isFinite(dre.resultadoLiquido)).toBe(true)
  })
})
