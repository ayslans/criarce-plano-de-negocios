export type SecaoPlano =
  | "capa"
  | "sumario"
  | "mercado"
  | "fofa"
  | "marketing"
  | "operacional"
  | "financeiro"
  | "parecer"

/** Chaves persistidas por PATCH /api/plans/:id/sections/:chave. */
export type ChaveSalvavel = SecaoPlano | "avaliacoes"

export type Tela = { codigo: string; nome: string; slug: string; secao: SecaoPlano }
export type Etapa = { numero: 1 | 2 | 3 | 4 | 5 | 6; nome: string; telas: Tela[] }

export const ETAPAS: readonly Etapa[] = [
  {
    numero: 1,
    nome: "Identificação",
    telas: [
      { codigo: "T1.01", nome: "Capa", slug: "capa", secao: "capa" },
      { codigo: "T1.02", nome: "Sumário", slug: "sumario", secao: "sumario" },
    ],
  },
  {
    numero: 2,
    nome: "Mercado",
    telas: [{ codigo: "T2.01 a T2.06", nome: "Mercado", slug: "mercado", secao: "mercado" }],
  },
  {
    numero: 3,
    nome: "Marketing",
    telas: [
      { codigo: "T3.01", nome: "Análise FOFA", slug: "fofa", secao: "fofa" },
      { codigo: "T3.02 a T3.07", nome: "Marketing", slug: "marketing", secao: "marketing" },
    ],
  },
  {
    numero: 4,
    nome: "Operacional",
    telas: [{ codigo: "T4.01", nome: "Operacional", slug: "operacional", secao: "operacional" }],
  },
  {
    numero: 5,
    nome: "Financeiro",
    telas: [
      { codigo: "T5.01 e T5.02", nome: "Investimentos", slug: "financeiro/investimentos", secao: "financeiro" },
      { codigo: "T5.03", nome: "Faturamento", slug: "financeiro/faturamento", secao: "financeiro" },
      { codigo: "T5.04", nome: "Mão de obra", slug: "financeiro/mao-de-obra", secao: "financeiro" },
      { codigo: "T5.05 e T5.06", nome: "Custos", slug: "financeiro/custos", secao: "financeiro" },
      { codigo: "T5.07", nome: "Tributos", slug: "financeiro/tributos", secao: "financeiro" },
      { codigo: "T5.09", nome: "Financiamento", slug: "financeiro/financiamento", secao: "financeiro" },
      { codigo: "T5.11", nome: "Sazonalidade", slug: "financeiro/sazonalidade", secao: "financeiro" },
      { codigo: "T5.10 e T5.12", nome: "DRE e indicadores", slug: "financeiro/dre-indicadores", secao: "financeiro" },
    ],
  },
  {
    numero: 6,
    nome: "Relatório",
    // `parecer` guarda o que o consultor escreveu antes do parecer do mentor. O relatório é a única tela que o mostra.
    telas: [{ codigo: "T6.02", nome: "Relatório", slug: "relatorio", secao: "parecer" }],
  },
]

type Posicao = { etapa: Etapa; tela: Tela }

const TELAS: readonly Posicao[] = ETAPAS.flatMap((etapa) => etapa.telas.map((tela) => ({ etapa, tela })))

const indiceDe = (slug: string) => TELAS.findIndex((p) => p.tela.slug === slug)

export const telaPorSlug = (slug: string): Posicao | undefined => TELAS[indiceDe(slug)]

export const proximaTela = (slug: string): Posicao | undefined => {
  const i = indiceDe(slug)
  return i < 0 ? undefined : TELAS[i + 1]
}

export const telaAnterior = (slug: string): Posicao | undefined => {
  const i = indiceDe(slug)
  return i < 0 ? undefined : TELAS[i - 1]
}

/** Extrai planId e slug de `/planos/{planId}/{slug}`. Fora de `/planos`, os dois vêm vazios. */
export function analisarCaminho(pathname: string): { planId: string; slug: string } {
  // A demonstração estática usa barra no fim: sem o filtro, o slug sairia "sumario/".
  const [raiz, planId = "", ...resto] = pathname.split("/").filter(Boolean)
  return raiz === "planos" ? { planId, slug: resto.join("/") } : { planId: "", slug: "" }
}
