import type { Financeiro } from "@/types/business-plan"
import { soma } from "./soma"

const MESES = 60

type Principal = Financeiro["financiamentos"]["principal"]
type Simples = Financeiro["financiamentos"]["fin2"]

export interface LinhaAmortizacao {
  mes: number
  juros: number
  amortizacao: number
  prestacao: number
  saldo: number
}

export interface ResultadoFinanciamento {
  /** Financiamento!C14 */
  iof: number
  /** Financiamento!C17: parcela do financiamento 1 (Tabela Price após a carência). */
  parcela: number
  /** Financiamento!C21:F80, 60 linhas. */
  tabela: LinhaAmortizacao[]
  /** Plan1!B8:BI8: soma dos quatro financiamentos em cada um dos 60 meses. */
  parcelasMensais: number[]
  /** Parcela mensal de Fin 2, Fin 3 e Outros em cada mês (Plan1!B5:BI7). */
  parcelasPorFinanciamento: { fin2: number[]; fin3: number[]; outros: number[] }
  /** `Financ.total` (Financiamento!C113): soma dos valores financiados, sem IOF nem tarifas. */
  total: number
  /** `Financ.Parcela` (Financiamento!C115) como entra no DRE!E49. */
  parcelaDre: number
}

/** PMT do Excel com o sinal invertido (parcela positiva). Taxa 0 vira `vp / n`; prazo <= 0 vira 0. */
export function pmt(taxa: number, n: number, vp: number): number {
  if (n <= 0) return 0
  if (taxa === 0) return vp / n
  return (vp * taxa) / (1 - (1 + taxa) ** -n)
}

/** Financiamento!C17: o prazo efetivo desconta a carência; sem valor informado a parcela é 0. */
const parcelaPrincipal = ({ valor, carencia, prazo, juros, tarifas }: Principal, iof: number) =>
  valor > 0 ? pmt(juros, prazo - carencia, valor + iof + tarifas) : 0

/** Financiamento!C90 e C101. */
const parcelaSimples = ({ valor, prazo, juros, tarifas }: Simples) => (valor > 0 ? pmt(juros, prazo, valor + tarifas) : 0)

/** Financiamento!C21:F80. A primeira linha cobra juros só sobre o valor (sem IOF e tarifas), como a planilha. */
function amortizar(p: Principal, iof: number, parcela: number): LinhaAmortizacao[] {
  const saldoInicial = p.valor + iof + p.tarifas
  const tabela: LinhaAmortizacao[] = []
  let saldoAnterior = saldoInicial
  for (let mes = 1; mes <= MESES; mes++) {
    const juros = (mes === 1 ? p.valor : saldoAnterior) * p.juros
    const amortizacao = mes <= p.prazo && mes > p.carencia ? parcela - juros : 0
    const saldo = Math.max(0, saldoAnterior - amortizacao)
    tabela.push({ mes, juros, amortizacao, prestacao: juros + amortizacao, saldo })
    saldoAnterior = saldo
  }
  return tabela
}

/** Plan1!B5:BI6: a parcela vale enquanto o mês couber no prazo do financiamento. */
const parcelasNoPrazo = (parcela: number, prazo: number) =>
  Array.from({ length: MESES }, (_, i) => (prazo >= i + 1 ? parcela : 0))

export function calcularFinanciamento(f: Financeiro): ResultadoFinanciamento {
  const { principal, fin2, fin3, outros } = f.financiamentos
  const iof = principal.iof * principal.valor
  const parcela = parcelaPrincipal(principal, iof)
  const parcelaFin2 = parcelaSimples(fin2)
  const parcelaFin3 = parcelaSimples(fin3)

  const tabela = amortizar(principal, iof, parcela)
  const parcelasPorFinanciamento = {
    fin2: parcelasNoPrazo(parcelaFin2, fin2.prazo),
    fin3: parcelasNoPrazo(parcelaFin3, fin3.prazo),
    outros: Array<number>(MESES).fill(outros.parcela),
  }
  const parcelasMensais = tabela.map(({ prestacao }, i) =>
    soma([prestacao, parcelasPorFinanciamento.fin2[i], parcelasPorFinanciamento.fin3[i], parcelasPorFinanciamento.outros[i]]),
  )
  const parcelaTotal = soma([parcela, parcelaFin2, parcelaFin3, outros.parcela])

  return {
    iof,
    parcela,
    tabela,
    parcelasMensais,
    parcelasPorFinanciamento,
    total: soma([principal.valor, fin2.valor, fin3.valor, outros.valor]),
    parcelaDre: parcelaTotal > 0 ? parcelaTotal : 0,
  }
}
