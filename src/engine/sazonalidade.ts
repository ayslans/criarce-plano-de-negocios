import type { Financeiro } from "@/types/business-plan"
import type { ResultadoDre } from "./dre"
import { soma } from "./soma"

const MESES_POR_ANO = 12
const DIA_MS = 86_400_000
/**
 * Dias somados à data do mês anterior (linha 9), por ano: 31 no ano 1 e no ano 3, 30 nos anos 2 e 4. O ano 5 tem
 * uma mistura de 30 e 31 digitada célula a célula na planilha, reproduzida mês a mês (Sazonalidade5!C9:N9).
 */
const DIAS_POR_ANO = [
  Array<number>(12).fill(31),
  Array<number>(12).fill(30),
  Array<number>(12).fill(31),
  Array<number>(12).fill(30),
  [30, 30, 30, 30, 30, 31, 30, 31, 31, 31, 30, 30],
]

export interface EntradaSazonalidade {
  dre: ResultadoDre
  /** `Tributos.federaisPorMes`, 60 meses: ajusta o custo variável quando a alíquota muda com o ano. */
  federaisPorMes: number[]
  /** `Plan1!B8:BI8`, 60 meses (Task 8). */
  parcelasMensais: number[]
  /** Nome `InvestimentoTotal` (Indicadores!C11). */
  investimentoTotal: number
  sazonalidade: Financeiro["sazonalidade"]
  /** Capa!I28, data local `aaaa-mm-dd`. */
  dataInicio: string
}

export interface MesProjecao {
  /** Linha 9, `aaaa-mm-dd`. */
  data: string
  receita: number
  custosVariaveis: number
  margem: number
  custosFixos: number
  resultadoOperacional: number
  investimentos: number
  outrosInvestimentos: number
  resultadoLiquido: number
  aporte: number
  /** Linha 19, "Acumulado no Ano". */
  acumulado: number
  /** Linha 20 dos anos 2 a 5, "Acumulado desde o início da atividade" (no ano 1 coincide com `acumulado`). */
  acumuladoDesdeInicio: number
  lucratividade: number | null
  rentabilidade: number | null
}

export interface ResultadoSazonalidade {
  /** 5 anos x 12 meses. */
  anos: MesProjecao[][]
  /** Plan1!B1:BI1. */
  acumuladoOperacional: number[]
  /** Plan1!B2:BI2. */
  acumuladoLiquido: number[]
  /** Sazonalidade!M29. */
  necessidadeCapitalGiroPrimeiroAno: number
  /** Sazonalidade!K31. */
  lucratividadeAno1: number | null
}

const razao = (valor: number, divisor: number): number | null => (divisor === 0 ? null : valor / divisor)

/** Interpreta `aaaa-mm-dd` como meia-noite UTC, para a soma de dias não sofrer com horário de verão. */
const utcDe = (iso: string): number => Date.parse(`${iso}T00:00:00Z`)
const isoDe = (utc: number): string => new Date(utc).toISOString().slice(0, 10)

const doisDigitos = (n: number) => String(n).padStart(2, "0")

/**
 * O schema só confere o formato `aaaa-mm-dd`, então "2025-13-45" chega aqui. Data que não sobrevive ao ida e volta
 * por `Date` (mês 13, dia 30 de fevereiro, zeros) é substituída pelo dia de hoje no fuso local, o mesmo padrão do schema.
 */
export function dataInicialValida(iso: string): string {
  const utc = utcDe(iso)
  if (Number.isFinite(utc) && isoDe(utc) === iso) return iso
  const hoje = new Date()
  return `${hoje.getFullYear()}-${doisDigitos(hoje.getMonth() + 1)}-${doisDigitos(hoje.getDate())}`
}

/** Linha 9 dos 5 anos: o primeiro mês parte de `Capa!I28`; os demais somam os dias da tabela acima (o primeiro mês do ano 1 não soma). */
function datasDosMeses(dataInicio: string): string[] {
  const dias = DIAS_POR_ANO.flat().map((d, i) => (i === 0 ? 0 : d))
  let atual = utcDe(dataInicialValida(dataInicio))
  return dias.map((d) => {
    atual += d * DIA_MS
    return isoDe(atual)
  })
}

/**
 * Ano-calendário de cada um dos 60 meses, contado em meses de calendário a partir do início do plano. Não usa a linha 9,
 * que soma 30 ou 31 dias fixos e pode cair no ano errado (início em 31/01/2026 põe o 12º mês em 07/01/2027).
 */
export function anosDosMeses(dataInicio: string): number[] {
  const [ano, mes] = dataInicialValida(dataInicio).split("-").map(Number)
  return DIAS_POR_ANO.flat().map((_, i) => ano + Math.floor((mes - 1 + i) / MESES_POR_ANO))
}

/**
 * Abas Sazonalidade a Sazonalidade5 e Plan1!B1:BI2. Cada ano usa o próprio estágio, índice e variação do custo fixo
 * (na planilha, os anos 2 a 5 seguem o ano 1; o domínio guarda os 5 anos). Aporte de capital fica em 0 (fomento fora do MVP).
 */
export function calcularSazonalidade({ dre, federaisPorMes, parcelasMensais, investimentoTotal, sazonalidade, dataInicio }: EntradaSazonalidade): ResultadoSazonalidade {
  const datas = datasDosMeses(dataInicio)
  // DRE!F14 já traz os tributos do primeiro mês; aqui entra só a diferença do ano de cada mês.
  const percentualCustosVariaveis = (global: number) =>
    dre.receita === 0 ? 0 : (dre.percentualCustosVariaveis ?? 0) + (federaisPorMes[global] - federaisPorMes[0]) / dre.receita
  let acumuladoDesdeInicio = 0

  const anos = sazonalidade.anos.map(({ estagio, indice, variacaoCustoFixo }, ano) => {
    let acumulado = 0
    return Array.from({ length: MESES_POR_ANO }, (_, mes): MesProjecao => {
      const global = ano * MESES_POR_ANO + mes
      const estagioDoMes = estagio[mes]
      const ativo = estagioDoMes !== "NA"
      const receita = ativo ? dre.receita * indice[mes] * estagioDoMes : 0
      const custosVariaveis = receita * percentualCustosVariaveis(global)
      const margem = receita - custosVariaveis
      const custosFixos = ativo ? dre.custosFixos * (1 + variacaoCustoFixo) : 0
      const resultadoOperacional = margem - custosFixos
      const investimentos = parcelasMensais[global] ?? 0
      const outrosInvestimentos = 0
      const resultadoLiquido = resultadoOperacional - investimentos - outrosInvestimentos
      const aporte = 0
      acumulado += resultadoLiquido + aporte
      acumuladoDesdeInicio += resultadoLiquido + aporte
      return {
        data: datas[global], receita, custosVariaveis, margem, custosFixos, resultadoOperacional, investimentos,
        outrosInvestimentos, resultadoLiquido, aporte, acumulado, acumuladoDesdeInicio,
        lucratividade: razao(resultadoLiquido, receita),
        rentabilidade: razao(resultadoLiquido, investimentoTotal),
      }
    })
  })

  const meses = anos.flat()
  const acumular = (valores: number[]) => valores.map((_, i) => soma(valores.slice(0, i + 1)))
  const ano1 = anos[0]
  const saldoFinalAno1 = ano1[MESES_POR_ANO - 1].acumulado

  return {
    anos,
    acumuladoOperacional: acumular(meses.map((m) => m.resultadoOperacional)),
    acumuladoLiquido: acumular(meses.map((m) => m.resultadoLiquido)),
    necessidadeCapitalGiroPrimeiroAno: saldoFinalAno1 > 0 ? 0 : -saldoFinalAno1,
    lucratividadeAno1: razao(soma(ano1.map((m) => m.resultadoLiquido)), soma(ano1.map((m) => m.receita))),
  }
}

