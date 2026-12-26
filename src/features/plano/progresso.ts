import { ETAPAS, type Etapa } from "@/lib/etapas"
import { planoPadrao } from "@/features/plano/schema"
import type { BusinessPlan } from "@/types/business-plan"

/**
 * Partes do plano que cada tela de entrada edita. DRE e indicadores (só parâmetros com padrão válido) e
 * Relatório (só leitura) ficam de fora: nunca "faltam", então não entram no denominador do progresso.
 */
export const PARTES_DA_TELA: Record<string, (p: BusinessPlan) => unknown[]> = {
  capa: (p) => [p.capa],
  sumario: (p) => [p.sumario],
  mercado: (p) => [p.mercado],
  fofa: (p) => [p.fofa],
  marketing: (p) => [p.marketing],
  operacional: (p) => [p.operacional],
  "financeiro/investimentos": (p) => [p.financeiro.investimentoFixo, p.financeiro.prazosEstoques],
  "financeiro/faturamento": (p) => [p.financeiro.faturamento],
  "financeiro/mao-de-obra": (p) => [p.financeiro.maoDeObra],
  "financeiro/custos": (p) => [p.financeiro.custosFixos, p.financeiro.outrosCustosVariaveis],
  "financeiro/tributos": (p) => [p.financeiro.regimeTributario],
  "financeiro/financiamento": (p) => [p.financeiro.financiamentos],
  "financeiro/sazonalidade": (p) => [p.financeiro.sazonalidade],
}

export const iguais = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a)
  const kb = Object.keys(b)
  return ka.length === kb.length && ka.every((k) => iguais((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

const entradasDe = ({ telas }: Etapa) => telas.filter((t) => t.slug in PARTES_DA_TELA)

/** Se há o que preencher na etapa. O Relatório só lê. */
export const temProgresso = (etapa: Etapa) => entradasDe(etapa).length > 0

/** Percentual (0 a 100) das telas de entrada de cada etapa com algum campo diferente do plano padrão. Etapa sem entrada fica fora. */
export function calcularProgresso(plano: BusinessPlan): Record<number, number> {
  const padrao = planoPadrao("")
  const preenchida = (slug: string) => {
    const partes = PARTES_DA_TELA[slug]
    if (!partes) return false
    const atuais = partes(plano)
    return partes(padrao).some((parte, i) => !iguais(parte, atuais[i]))
  }
  return Object.fromEntries(
    ETAPAS.filter(temProgresso).map((etapa) => {
      const entradas = entradasDe(etapa)
      return [etapa.numero, Math.round((100 * entradas.filter((t) => preenchida(t.slug)).length) / entradas.length)]
    }),
  )
}
