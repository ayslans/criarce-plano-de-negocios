import type { Financeiro } from "@/types/business-plan"
import { type Cenarios, type Realizacao, calcularCenarios, calcularRealizacao, dividir } from "./cenarios"
import type { ResultadoDre } from "./dre"
import type { Faturamento } from "./faturamento"
import type { ResultadoFinanciamento } from "./financiamento"
import { type Investimento, capitalGiroCiclo, capitalGiroSaldo } from "./investimento"
import type { ResultadoSazonalidade } from "./sazonalidade"
import { soma } from "./soma"

export type { Cenario, Cenarios, Realizacao } from "./cenarios"

const MESES = 60
export const PAYBACK_MAXIMO = "Superior a 60 meses"

/** Valor presente de `fluxos`, com o primeiro fluxo no período `inicio`. */
const descontar = (taxa: number, fluxos: number[], inicio: number) => soma(fluxos.map((c, i) => c / (1 + taxa) ** (i + inicio)))

/** NPV do Excel (Indicadores!F57): o primeiro fluxo é descontado um período. */
export const vpl = (taxa: number, fluxos: number[]): number => descontar(taxa, fluxos, 1)

const TOLERANCIA = 1e-10

/** Newton a partir de `chute`; `null` se sair do domínio, divergir ou passar de 100 iterações. */
function newton(fluxos: number[], chute: number): number | null {
  let taxa = chute
  for (let i = 0; i < 100; i++) {
    const derivada = soma(fluxos.map((c, k) => (-k * c) / (1 + taxa) ** (k + 1)))
    const proxima = taxa - descontar(taxa, fluxos, 0) / derivada
    if (!Number.isFinite(proxima) || proxima <= -1) return null
    if (Math.abs(proxima - taxa) < TOLERANCIA) return proxima
    taxa = proxima
  }
  return null
}

/** Bisseção na primeira troca de sinal de uma varredura logarítmica de (1 + taxa) entre e^-7 e e^7. */
function bissecao(fluxos: number[]): number | null {
  const valor = (taxa: number) => descontar(taxa, fluxos, 0)
  const taxaDe = (passo: number) => Math.exp(-7 + passo * 0.01) - 1
  for (let passo = 0; passo < 1400; passo++) {
    let [baixo, alto] = [taxaDe(passo), taxaDe(passo + 1)]
    if (Math.sign(valor(baixo)) * Math.sign(valor(alto)) > 0) continue
    for (let i = 0; i < 200; i++) {
      const meio = (baixo + alto) / 2
      ;[baixo, alto] = Math.sign(valor(baixo)) * Math.sign(valor(meio)) <= 0 ? [baixo, meio] : [meio, alto]
    }
    return (baixo + alto) / 2
  }
  return null
}

/** IRR do Excel (Indicadores!F56): `null` sem raiz, que a planilha exibe como "Inferior a zero". */
export function tir(fluxos: number[], chute = 0.1): number | null {
  if (!fluxos.some((c) => c > 0) || !fluxos.some((c) => c < 0)) return null
  return newton(fluxos, chute) ?? bissecao(fluxos)
}

/** Média como o AVERAGE do Excel: um `#DIV/0!` no intervalo contamina o resultado (aqui, `null`). */
const media = (valores: (number | null)[]): number | null =>
  valores.some((v) => v === null) ? null : soma(valores as number[]) / valores.length

/**
 * HLOOKUP(`alvo`, linha, ..., 1) + 1 (Indicadores!F51, F52). A busca aproximada do Excel é binária e
 * supõe a linha ordenada; com a série acumulada, que oscila, o resultado depende desse algoritmo e é reproduzido.
 * Sem valor <= `alvo` o Excel dá `#N/A`; o motor devolve 1 (o investimento já foi superado no mês 1).
 */
function payback(acumulado: number[], alvo: number): number | typeof PAYBACK_MAXIMO {
  let [baixo, alto, achado] = [0, acumulado.length - 1, -1]
  while (baixo <= alto) {
    const meio = Math.floor((baixo + alto) / 2)
    if (acumulado[meio] <= alvo) [achado, baixo] = [meio, meio + 1]
    else alto = meio - 1
  }
  const meses = achado + 2
  return meses > MESES ? PAYBACK_MAXIMO : meses
}

export interface PontoEquilibrio {
  operacionalMensal: number | null
  operacionalDiario: number | null
  financeiroMensal: number | null
  financeiroDiario: number | null
  economicoMensal: number | null
  economicoDiario: number | null
}

export interface ResultadoIndicadores {
  /** C9: investimento fixo + estoque inicial. */
  investimento: number
  /** C10. */
  capitalGiro: number
  /** C11, nome `InvestimentoTotal`. */
  investimentoTotal: number
  /** C13: valor a financiar do financiamento principal. */
  financiamento: number
  /** C14. */
  capitalProprio: number
  pontoEquilibrio: PontoEquilibrio
  /** F40: necessidade de capital de giro pelo ciclo financeiro. */
  cicloFinanceiro: number
  /** F41: necessidade de capital de giro pelo saldo do balanço. */
  saldoBalanco: number
  /** C41. */
  rotacaoEstoque: number | null
  /** F47. */
  lucratividadeMedia: number | null
  /** C51. */
  rentabilidadeMedia: number | null
  /** C52 (Plan1!B10). */
  rentabilidade60Meses: number | null
  /** F51. */
  paybackOperacional: number | typeof PAYBACK_MAXIMO
  /** F52. */
  paybackFinal: number | typeof PAYBACK_MAXIMO
  /** C55. */
  grauEndividamento: number | null
  /** F55. */
  tma: number
  /** F56; `null` é o "Inferior a zero" da planilha. */
  tir: number | null
  /** F57. */
  vpl: number
  realizacao: Realizacao[]
  cenarios: Cenarios
}

export interface EntradaIndicadores {
  financeiro: Financeiro
  faturamento: Faturamento
  /** Já com o capital de giro do ramo escolhido (ver `calcularInvestimento`). */
  investimento: Investimento
  dre: ResultadoDre
  financiamento: ResultadoFinanciamento
  sazonalidade: ResultadoSazonalidade
}

export function calcularIndicadores(entrada: EntradaIndicadores): ResultadoIndicadores {
  const { financeiro, faturamento, investimento, dre, financiamento, sazonalidade } = entrada
  const { diasUteis, tma, lucroDesejado } = financeiro.indicadores
  const { investimentoTotal } = investimento
  const mensais = sazonalidade.anos.flat()
  const margem = dividir(dre.margemContribuicao, dre.receita) // Indicadores!C46 = DRE!F24
  const equilibrio = (custos: number) => (margem === null ? null : dividir(custos, margem))
  const diario = (mensal: number | null) => (mensal === null ? null : mensal / diasUteis)
  const operacional = equilibrio(dre.custosFixos) // C20
  const financeiroMensal = equilibrio(dre.custosFixos + dre.investimentos) // C24
  const economico = equilibrio(dre.custosFixos + dre.investimentos + lucroDesejado) // C29
  const fluxos = [-investimentoTotal, ...sazonalidade.anos.map((ano) => ano[ano.length - 1].acumulado)] // Plan1!A15:F15
  const entradaCenarios = { indicadores: financeiro.indicadores, dre, faturamento, totalFixo: investimento.totalFixo }

  return {
    investimento: investimento.totalFixo + investimento.estoqueInicial,
    capitalGiro: investimento.capitalGiro,
    investimentoTotal,
    financiamento: financeiro.financiamentos.principal.valor,
    capitalProprio: investimentoTotal - financeiro.financiamentos.principal.valor,
    pontoEquilibrio: {
      operacionalMensal: operacional,
      operacionalDiario: diario(operacional),
      financeiroMensal,
      financeiroDiario: diario(financeiroMensal),
      economicoMensal: economico,
      economicoDiario: diario(economico),
    },
    cicloFinanceiro: capitalGiroCiclo(financeiro, dre.receita),
    saldoBalanco: capitalGiroSaldo(financeiro, dre.receita, { custosVariaveis: dre.custosVariaveis, custosFixos: dre.custosFixos }),
    rotacaoEstoque: dividir(investimento.estoqueInicial, dre.receita / diasUteis),
    lucratividadeMedia: media(mensais.map((m) => m.lucratividade)),
    rentabilidadeMedia: media(mensais.map((m) => m.rentabilidade)),
    // Plan1!B10 soma a linha 2, que já é acumulada (C-IND-10).
    rentabilidade60Meses: dividir(soma(sazonalidade.acumuladoLiquido), investimentoTotal),
    paybackOperacional: payback(sazonalidade.acumuladoOperacional, investimentoTotal),
    paybackFinal: payback(sazonalidade.acumuladoLiquido, investimentoTotal),
    grauEndividamento: dividir(financiamento.total, investimentoTotal),
    tma,
    tir: tir(fluxos, tma),
    vpl: vpl(tma, fluxos),
    realizacao: calcularRealizacao(entradaCenarios),
    cenarios: calcularCenarios(entradaCenarios),
  }
}
