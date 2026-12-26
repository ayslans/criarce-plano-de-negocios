import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import type { CampoDef } from "@/components/shared/CampoFormulario"
import { CAMPOS_LAYOUT, CAMPOS_PROCESSO, CAMPOS_SUMARIO, QUADRANTES_FOFA } from "@/features/estrategico/campos-estrategico"
import {
  CAMPOS_COMUNICACAO,
  CAMPOS_DISTRIBUICAO,
  CAMPOS_FORCA_VENDAS,
  CAMPOS_PROMOCAO,
  VALORES_PRODUTO,
} from "@/features/estrategico/campos-marketing"
import type { SecaoDocumento } from "@/features/documentos/secoes"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import {
  CAMPOS_CONSUMIDORES_PF,
  CAMPOS_CONSUMIDORES_PJ,
  CAMPOS_NECESSIDADES,
  CAMPOS_SEGMENTACAO,
} from "@/features/mercado/campos-mercado"
import { ORIENTACOES_MERCADO } from "@/features/mercado/orientacoes"

export type CampoAssistido = { id: string; rotulo: string; orientacao: string; lista: boolean }
export type BlocoAssistido = {
  secao: "sumario" | "mercado" | "fofa" | "marketing" | "operacional"
  titulo: string
  finalidade: string
  campos: readonly CampoAssistido[]
}
/** Id do campo → textos da tela. */
export type Rascunho = Record<string, string[]>

/** Mudar o texto do consentimento exige uma versão nova, e com ela um novo aceite. */
export const VERSAO_CONSENTIMENTO = 2

// Dados pessoais e financeiros: nunca são enviados à IA.
const EXCLUIDOS = new Set([
  "dadosEmpresarios",
  "fontesRecursos",
  "funcoes",
  "distribuicao.contratoLocacao",
  "forcaVendas.remuneracao",
  "consumidores.pf.precosPraticados",
  "consumidores.pf.gastoMedio",
  "consumidores.pj.situacaoFinanceira",
  "consumidores.pj.sazonalidadeGastoMedio",
])

// Sem o `exemplo` da ajuda: a IA o copiava como se fosse um fato do negócio.
const orientar = ({ itens }: Orientacao, rotulo: string) => itens.find((i) => i.campo === rotulo)?.como ?? ""

/** O `id` é o caminho do campo no formulário da seção. */
const deCampos = (campos: readonly CampoDef[], orientacao: Orientacao, prefixo = ""): CampoAssistido[] =>
  campos
    .filter((c) => c.tipo === "area" || c.nome === "setor")
    .map((c) => ({ id: prefixo + c.nome, rotulo: c.rotulo, orientacao: orientar(orientacao, c.rotulo), lista: false }))
    .filter((c) => !EXCLUIDOS.has(c.id))

const daFofa = (nome: (typeof QUADRANTES_FOFA)[number]["nome"]): BlocoAssistido => {
  const { titulo } = QUADRANTES_FOFA.find((q) => q.nome === nome)!
  const orientacao = ORIENTACOES_ESTRATEGICO[nome]
  return {
    secao: "fofa",
    titulo,
    finalidade: orientacao.finalidade,
    campos: [{ id: nome, rotulo: titulo, orientacao: orientar(orientacao, titulo), lista: true }],
  }
}

const { sumario, produto, promocao, comunicacao, distribuicao, forcaVendas, processo, layout } = ORIENTACOES_ESTRATEGICO
const { necessidades, segmentacao, consumidoresPf, consumidoresPj } = ORIENTACOES_MERCADO

/** Seções e campos que a IA atende. É também a lista de permissão da API: rode `npx tsx scripts/gerar-catalogo-ia.ts` ao mudar. */
export const BLOCOS = {
  sumario: {
    secao: "sumario",
    titulo: "Visão geral do negócio",
    finalidade: sumario.finalidade,
    campos: deCampos(CAMPOS_SUMARIO, sumario),
  },
  forcas: daFofa("forcas"),
  fraquezas: daFofa("fraquezas"),
  oportunidades: daFofa("oportunidades"),
  ameacas: daFofa("ameacas"),
  produto: {
    secao: "marketing",
    titulo: "Produto",
    finalidade: produto.finalidade,
    campos: VALORES_PRODUTO.map(({ nome, rotulo }) => ({
      id: `produto.${nome}.descricao`,
      rotulo,
      orientacao: orientar(produto, rotulo),
      lista: false,
    })),
  },
  promocao: {
    secao: "marketing",
    titulo: "Promoção",
    finalidade: promocao.finalidade,
    campos: deCampos(CAMPOS_PROMOCAO, promocao, "promocao."),
  },
  comunicacao: {
    secao: "marketing",
    titulo: "Comunicação",
    finalidade: comunicacao.finalidade,
    campos: deCampos(CAMPOS_COMUNICACAO, comunicacao, "comunicacao."),
  },
  distribuicao: {
    secao: "marketing",
    titulo: "Distribuição",
    finalidade: distribuicao.finalidade,
    campos: deCampos(CAMPOS_DISTRIBUICAO, distribuicao, "distribuicao."),
  },
  forcaVendas: {
    secao: "marketing",
    titulo: "Força de vendas",
    finalidade: forcaVendas.finalidade,
    campos: deCampos(CAMPOS_FORCA_VENDAS, forcaVendas, "forcaVendas."),
  },
  processo: {
    secao: "operacional",
    titulo: "Processo operacional",
    finalidade: processo.finalidade,
    campos: deCampos(CAMPOS_PROCESSO, processo),
  },
  layout: {
    secao: "operacional",
    titulo: "Layout",
    finalidade: layout.finalidade,
    campos: deCampos(CAMPOS_LAYOUT, layout, "layout."),
  },
  necessidades: {
    secao: "mercado",
    titulo: "Necessidades que o produto atende",
    finalidade: necessidades.finalidade,
    campos: deCampos(CAMPOS_NECESSIDADES, necessidades, "necessidades."),
  },
  segmentacao: {
    secao: "mercado",
    titulo: "Segmentação de mercado",
    finalidade: segmentacao.finalidade,
    campos: deCampos(CAMPOS_SEGMENTACAO, segmentacao, "segmentacao."),
  },
  consumidoresPf: {
    secao: "mercado",
    titulo: "Consumidores pessoa física",
    finalidade: consumidoresPf.finalidade,
    campos: deCampos(CAMPOS_CONSUMIDORES_PF, consumidoresPf, "consumidores.pf."),
  },
  consumidoresPj: {
    secao: "mercado",
    titulo: "Consumidores pessoa jurídica",
    finalidade: consumidoresPj.finalidade,
    campos: deCampos(CAMPOS_CONSUMIDORES_PJ, consumidoresPj, "consumidores.pj."),
  },
} satisfies Record<string, BlocoAssistido>

export type BlocoId = keyof typeof BLOCOS

/** Um campo por seção: o `id` é o `campo` dela. */
export const camposDoDocumento = ({ campo, titulo, orientacao }: SecaoDocumento): CampoAssistido[] => [
  { id: campo, rotulo: titulo, orientacao: orientar(orientacao, titulo), lista: false },
]
