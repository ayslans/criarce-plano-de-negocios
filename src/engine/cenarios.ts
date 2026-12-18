import type { Financeiro } from "@/types/business-plan"
import type { ResultadoDre } from "./dre"
import type { Faturamento } from "./faturamento"

/** Razão com divisor zero ou resultado não finito vira `null` (o Excel dá `#DIV/0!`). */
export const dividir = (valor: number, divisor: number): number | null => {
  const razao = valor / divisor
  return divisor === 0 || !Number.isFinite(razao) ? null : razao
}

/** Uma coluna de Indicadores!J20:M28 (Realização do Previsto). */
export interface Realizacao {
  /** J19:M19, fração da receita prevista. */
  fator: number
  receita: number
  custoVariavel: number
  custoFixo: number
  custoTotal: number
  resultadoOperacional: number
  investimentos: number
  resultado: number
  lucratividade: number | null
  rentabilidade: number | null
}

/** Um quadro de Indicadores!B62:F86 (Simulação de Cenários). */
export interface Cenario {
  receita: number
  custoVariavel: number
  custoFixo: number
  resultadoOperacional: number
  investimentos: number
  resultadoFinal: number
}

export interface Cenarios {
  acrescimoPreco: Cenario
  acrescimoVendas: Cenario
  reducaoCustoMercadoria: Cenario
  reducaoCustoFixo: Cenario
  descontos: Cenario
}

export interface EntradaCenarios {
  indicadores: Financeiro["indicadores"]
  dre: ResultadoDre
  faturamento: Faturamento
  /** InvestFixo!D61. */
  totalFixo: number
}

/** DRE!F14 e F15 viram 0 com receita 0 (a receita também é 0, então nenhum valor muda). */
const sobreReceita = (valor: number, receita: number) => dividir(valor, receita) ?? 0

/** Indicadores!J20:M28. A rentabilidade da 1ª coluna é o literal 0 (J28), não fórmula. */
export function calcularRealizacao({ indicadores, dre, totalFixo }: EntradaCenarios): Realizacao[] {
  const percentualCv = dre.percentualCustosVariaveis ?? 0
  return indicadores.realizacaoPrevisto.map((fator, k) => {
    const receita = dre.receita * fator
    const custoVariavel = receita * percentualCv
    const resultadoOperacional = receita - custoVariavel - dre.custosFixos
    const resultado = resultadoOperacional - dre.investimentos
    return {
      fator,
      receita,
      custoVariavel,
      custoFixo: dre.custosFixos,
      custoTotal: custoVariavel + dre.custosFixos + dre.investimentos,
      resultadoOperacional,
      investimentos: dre.investimentos,
      resultado,
      lucratividade: dividir(resultado, receita),
      rentabilidade: k === 0 ? 0 : dividir(resultado, totalFixo),
    }
  })
}

/** Indicadores!B62:F86. O imposto de renda (DRE!E51) entra só no resultado final. */
export function calcularCenarios({ indicadores, dre, faturamento }: EntradaCenarios): Cenarios {
  const { acrescimoPreco: acrescimo, descontoPolitica: desconto } = indicadores
  const { receita, custosVariaveis, custosFixos, investimentos, irpjCsll } = dre
  const percentualCv = dre.percentualCustosVariaveis ?? 0
  const percentualCmv = sobreReceita(faturamento.cmv + faturamento.cds, receita) // DRE!F15

  const cenario = (receitaCenario: number, custoVariavel: number, custoFixo: number): Cenario => {
    const resultadoOperacional = receitaCenario - custoVariavel - custoFixo
    return {
      receita: receitaCenario, custoVariavel, custoFixo, resultadoOperacional, investimentos,
      resultadoFinal: resultadoOperacional - investimentos - irpjCsll,
    }
  }

  const receitaMaior = receita * (1 + acrescimo)
  return {
    acrescimoPreco: cenario(receitaMaior, custosVariaveis, custosFixos), // C63:C68
    acrescimoVendas: cenario(receitaMaior, receitaMaior * percentualCv, custosFixos), // F63:F68
    reducaoCustoMercadoria: cenario( // C72:C77: C71 = C62, a redução repete o acréscimo
      receita, receita * (percentualCv - percentualCmv) + (faturamento.cmv + faturamento.cds) * (1 - acrescimo), custosFixos,
    ),
    reducaoCustoFixo: cenario(receita, receita * percentualCv, custosFixos * (1 - acrescimo)), // F72:F77: F71 = C62
    descontos: cenario(receita * (1 - desconto), custosVariaveis, custosFixos), // C81:C86
  }
}
