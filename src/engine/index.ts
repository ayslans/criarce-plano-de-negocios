import type { BusinessPlan } from "@/types/business-plan"
import { calcularCustosFixos, calcularOutrosCustosVariaveis } from "./custos"
import { calcularDre } from "./dre"
import { calcularPessoal } from "./encargos"
import { calcularFaturamento } from "./faturamento"
import { calcularFinanciamento } from "./financiamento"
import { calcularIndicadores } from "./indicadores"
import { calcularInvestimento } from "./investimento"
import { anosDosMeses, calcularSazonalidade } from "./sazonalidade"
import { calcularTributos } from "./tributos"

export type { Cenario, Cenarios, Realizacao, ResultadoIndicadores } from "./indicadores"
export type { Investimento } from "./investimento"
export type { Faturamento } from "./faturamento"
export type { Pessoal } from "./encargos"
export type { OutrosCustosVariaveis } from "./custos"
export type { LinhaDre, ResultadoDre } from "./dre"
export type { ResultadoFinanciamento } from "./financiamento"
export type { MesProjecao, ResultadoSazonalidade } from "./sazonalidade"
export type { Tributos } from "./tributos"

export interface ResultadoPlano {
  investimento: ReturnType<typeof calcularInvestimento>
  faturamento: ReturnType<typeof calcularFaturamento>
  pessoal: ReturnType<typeof calcularPessoal>
  custosFixos: ReturnType<typeof calcularCustosFixos>
  outrosCV: ReturnType<typeof calcularOutrosCustosVariaveis>
  tributos: ReturnType<typeof calcularTributos>
  financiamento: ReturnType<typeof calcularFinanciamento>
  dre: ReturnType<typeof calcularDre>
  sazonalidade: ReturnType<typeof calcularSazonalidade>
  indicadores: ReturnType<typeof calcularIndicadores>
}

/**
 * Única entrada do motor para telas e store. Encadeia os módulos como a planilha encadeia as abas.
 * O capital de giro pelo saldo do balanço depende do DRE, que depende da depreciação do investimento: por isso o
 * investimento é calculado duas vezes, antes do DRE (só a depreciação importa) e depois, já com os totais do DRE.
 * O `InvestimentoTotal` final alimenta a sazonalidade (rentabilidade) e os indicadores; não há ciclo.
 * Nunca lança para um plano válido no schema.
 */
export function calcularPlano({ financeiro: f }: BusinessPlan): ResultadoPlano {
  const faturamento = calcularFaturamento(f)
  const pessoal = calcularPessoal(f)
  const custosFixos = calcularCustosFixos(f, pessoal, calcularInvestimento(f))
  const financiamento = calcularFinanciamento(f)
  const tributos = calcularTributos(f, {
    faturamento: faturamento.faturamento,
    vendasProdutos: faturamento.produtos,
    cmv: faturamento.cmv,
    cds: faturamento.cds,
    folha: pessoal.folha,
    proLabore: pessoal.proLaboreComInss,
    custosFixos: custosFixos.total,
    parcelaFinanciamento: financiamento.parcelaDre,
  }, anosDosMeses(f.dataInicio))
  const outrosCV = calcularOutrosCustosVariaveis(f, faturamento.faturamento)
  const dre = calcularDre({
    faturamento: faturamento.faturamento,
    cmv: faturamento.cmv,
    cds: faturamento.cds,
    prazos: f.prazosEstoques,
    tributos,
    outrosCV,
    custosFixos,
    parcelaFinanciamento: financiamento.parcelaDre,
  })
  const investimento = calcularInvestimento(f, { custosVariaveis: dre.custosVariaveis, custosFixos: dre.custosFixos })
  const sazonalidade = calcularSazonalidade({
    dre,
    federaisPorMes: tributos.federaisPorMes,
    parcelasMensais: financiamento.parcelasMensais,
    investimentoTotal: investimento.investimentoTotal,
    sazonalidade: f.sazonalidade,
    dataInicio: f.dataInicio,
  })
  const indicadores = calcularIndicadores({ financeiro: f, faturamento, investimento, dre, financiamento, sazonalidade })
  return { investimento, faturamento, pessoal, custosFixos, outrosCV, tributos, financiamento, dre, sazonalidade, indicadores }
}