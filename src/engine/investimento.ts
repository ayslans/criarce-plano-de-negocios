import type { Financeiro } from "@/types/business-plan"
import { calcularFaturamento } from "./faturamento"
import { soma } from "./soma"

export interface Investimento {
  totalFixo: number
  depreciacaoMensal: number
  /** CustoFixo!D20: igual a `depreciacaoMensal`, mas sem a taxa da franquia (a planilha a omite). */
  depreciacaoCustoFixo: number
  estoqueInicial: number
  capitalGiro: number
  investimentoTotal: number
}

/** Valores do DRE usados só no capital de giro pelo saldo do balanço (Indicadores!F41). */
export interface CustosDre {
  custosVariaveis: number
  custosFixos: number
}

const total = (grupo: { itens: { valor: number }[] }) => soma(grupo.itens.map((i) => i.valor))
const depreciacao = (grupo: { taxaDepreciacao: number; itens: { valor: number }[] }) => total(grupo) * grupo.taxaDepreciacao

/** Indicadores!C10: ciclo financeiro (F40) ou saldo do balanço (F41), conforme `indicadores.capitalGiro`. */
function capitalDeGiro(f: Financeiro, faturamento: number, custos: CustosDre): number {
  const { percentualPrazoVenda, diasPrazoVenda, percentualPrazoCompra, diasPrazoCompra, diasEstoque, estoqueInicial } = f.prazosEstoques
  const aPrazo = faturamento * (percentualPrazoVenda / 100) // DRE!E12
  if (f.indicadores.capitalGiro === "SALDO_BALANCO")
    return Math.max(0, aPrazo + estoqueInicial - (custos.custosVariaveis + custos.custosFixos) * (percentualPrazoCompra / 100))
  const receita = faturamento * ((100 - percentualPrazoVenda) / 100) + aPrazo // DRE!E10
  const prazoMedioVenda = (diasPrazoVenda * percentualPrazoVenda) / 100 // PrazosEstoques!D12
  const prazoMedioCompra = (diasPrazoCompra * percentualPrazoCompra) / 100 // PrazosEstoques!D18
  return Math.max(0, (receita / f.indicadores.diasUteis) * (prazoMedioVenda + diasEstoque - prazoMedioCompra))
}

/**
 * InvestFixo!D61 e E61, PrazosEstoques!C25 e nome `InvestimentoTotal` (Indicadores!C11).
 * `custos` só importa com `capitalGiro = "SALDO_BALANCO"`; o orquestrador passa os totais do DRE.
 */
export function calcularInvestimento(f: Financeiro, custos: CustosDre = { custosVariaveis: 0, custosFixos: 0 }): Investimento {
  const { construcoes, maquinas, moveis, computadores, taxaFranquia, veiculos, outros } = f.investimentoFixo
  const totalOutros = total(outros)
  const depreciacaoOutros = soma(outros.itens.map((i) => i.valor * i.taxaDepreciacao)) // InvestFixo!F50
  const depreciacaoSemFranquia = depreciacao(construcoes) + depreciacao(maquinas) + depreciacao(moveis) + depreciacao(computadores) + depreciacao(veiculos) + depreciacaoOutros
  const totalFixo = total(construcoes) + total(maquinas) + total(moveis) + total(computadores) + total(taxaFranquia) + total(veiculos) + totalOutros
  const { estoqueInicial } = f.prazosEstoques
  const capitalGiro = capitalDeGiro(f, calcularFaturamento(f).faturamento, custos)
  return {
    totalFixo,
    depreciacaoMensal: (depreciacaoSemFranquia + depreciacao(taxaFranquia)) / 12,
    depreciacaoCustoFixo: depreciacaoSemFranquia / 12,
    estoqueInicial,
    capitalGiro,
    investimentoTotal: totalFixo + estoqueInicial + capitalGiro,
  }
}
