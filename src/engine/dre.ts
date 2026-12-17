import type { Financeiro } from "@/types/business-plan"
import type { ItemCusto, OutrosCustosVariaveis } from "./custos"
import { soma } from "./soma"
import type { Tributos } from "./tributos"

export interface LinhaDre {
  id: string
  rotulo: string
  valor: number
  /** Valor / receita (coluna F). `null` com receita zero. */
  percentual: number | null
  filhos?: LinhaDre[]
}

export interface EntradaDre {
  /** Nome `Faturamento`. */
  faturamento: number
  cmv: number
  cds: number
  prazos: Financeiro["prazosEstoques"]
  tributos: Tributos
  outrosCV: OutrosCustosVariaveis
  custosFixos: { itens: ItemCusto[]; total: number }
  /** `Financ.Parcela` (DRE!E49). */
  parcelaFinanciamento: number
}

export interface ResultadoDre {
  linhas: LinhaDre[]
  receita: number
  custosVariaveis: number
  /** DRE!F14. */
  percentualCustosVariaveis: number | null
  margemContribuicao: number
  custosFixos: number
  resultadoOperacional: number
  investimentos: number
  irpjCsll: number
  resultadoLiquido: number
}

const razao = (valor: number, receita: number): number | null => (receita === 0 ? null : valor / receita)

/** Monta o DRE (aba DRE, coluna E valores e F percentuais). Os percentuais manuais DRE!D16:D18 não existem no modelo: vale sempre o regime escolhido. */
export function calcularDre(entrada: EntradaDre): ResultadoDre {
  const { faturamento, cmv, cds, prazos, tributos, outrosCV, custosFixos, parcelaFinanciamento } = entrada
  const { federais, icms, iss, irpj, csll } = tributos.dre

  const receita = faturamento
  const vendasPrazo = faturamento * (prazos.percentualPrazoVenda / 100)
  const vendasVista = faturamento * ((100 - prazos.percentualPrazoVenda) / 100)
  const irpjCsll = irpj + csll
  const custosVariaveis = soma([
    cmv + cds, federais, icms, iss, outrosCV.inadimplencia, outrosCV.comissoes, outrosCV.cartoes, outrosCV.outros,
  ])
  const margemContribuicao = receita - custosVariaveis + irpjCsll
  const resultadoOperacional = margemContribuicao - custosFixos.total
  const investimentos = parcelaFinanciamento > 0 ? parcelaFinanciamento : 0
  const resultadoLiquido = resultadoOperacional - investimentos - irpjCsll

  const l = (id: string, rotulo: string, valor: number, filhos?: LinhaDre[]): LinhaDre => ({
    id, rotulo, valor, percentual: razao(valor, receita), ...(filhos ? { filhos } : {}),
  })

  const linhas = [
    l("receita", "1. Receita Total", receita, [
      l("vendas-vista", "Vendas (à vista)", vendasVista),
      l("vendas-prazo", "Vendas (a prazo)", vendasPrazo),
    ]),
    l("custos-variaveis", "2. Custos Variáveis Totais", custosVariaveis, [
      l("custo-mercadoria-servico", "Previsão de Custos (Custo da Mercadoria + Custo do Serviço)", cmv + cds),
      l("impostos-federais", "Impostos Federais (PIS, COFINS, IPI ou Simples)", federais),
      l("icms", "Impostos Estaduais (ICMS)", icms),
      l("iss", "Imposto Municipal (ISS)", iss),
      l("inadimplencia", "Previsão de Inadimplência", outrosCV.inadimplencia),
      l("comissoes", "Comissões", outrosCV.comissoes),
      l("cartoes", "Cartões de Crédito e Débito", outrosCV.cartoes),
      l("outros-cv", "Outros Custos Variáveis", outrosCV.outros),
    ]),
    l("margem", "3. Margem de Contribuição", margemContribuicao),
    l("custos-fixos", "4. Custos Fixos Totais", custosFixos.total,
      custosFixos.itens.map((item, i) => l(`custo-fixo-${i + 1}`, item.nome, item.valor))),
    l("resultado-operacional", "5. Resultado Operacional", resultadoOperacional),
    l("investimentos", "6. Investimentos", investimentos, [l("financiamento", "Financiamento", investimentos)]),
    l("irpj-csll", "7. Imposto de Renda e Contribuição Social (Presumido/Real)", irpjCsll, [
      l("irpj", "Imposto de Renda Pessoa Jurídica - IRPJ", irpj),
      l("csll", "Contribuição Social - CS", csll),
    ]),
    l("resultado-liquido", "8. Resultado Líquido Financeiro", resultadoLiquido),
  ]

  return {
    linhas, receita, custosVariaveis, percentualCustosVariaveis: razao(custosVariaveis, receita),
    margemContribuicao, custosFixos: custosFixos.total, resultadoOperacional, investimentos, irpjCsll, resultadoLiquido,
  }
}
