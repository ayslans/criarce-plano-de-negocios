import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import type { BlocoId } from "@/features/assistente/blocos"
import { ORIENTACOES_ESTRATEGICO as E } from "@/features/estrategico/orientacoes"
import { ORIENTACOES_FINANCEIRO as F } from "@/features/financeiro/orientacoes"
import { ORIENTACOES_MERCADO as M } from "@/features/mercado/orientacoes"
import { iguais } from "@/features/plano/progresso"
import { planoPadrao } from "@/features/plano/schema"
import { formatarData } from "@/lib/formatters"
import type { BusinessPlan } from "@/types/business-plan"

/** Sem `bloco`, a seção não tem sugestão da IA. */
export type SecaoDaTela = { orientacao: Orientacao; bloco?: BlocoId; partes: (plano: BusinessPlan) => unknown[] }

const investimento = (orientacao: Orientacao, grupo: keyof BusinessPlan["financeiro"]["investimentoFixo"]): SecaoDaTela => ({
  orientacao,
  partes: (p) => [p.financeiro.investimentoFixo[grupo]],
})

const financiamento = (orientacao: Orientacao, chave: keyof BusinessPlan["financeiro"]["financiamentos"]): SecaoDaTela => ({
  orientacao,
  partes: (p) => [p.financeiro.financiamentos[chave]],
})

/** O plano novo traz como início o dia em que foi criado, no fuso do servidor ou no da pessoa. Amanhã, esse dia ainda não é uma resposta. */
const comecaNaCriacao = ({ criadoEm, financeiro: { dataInicio } }: BusinessPlan) =>
  criadoEm.startsWith(dataInicio) || formatarData(criadoEm) === formatarData(dataInicio)

/** Os cartões de cada tela de preenchimento, na ordem em que aparecem. Resumos, gráficos e tabelas calculadas ficam de fora. */
export const SECOES_DA_TELA: Record<string, readonly SecaoDaTela[]> = {
  capa: [{ orientacao: E.capa, partes: (p) => [p.capa] }],
  sumario: [{ orientacao: E.sumario, bloco: "sumario", partes: (p) => [p.sumario] }],
  mercado: [
    { orientacao: M.necessidades, bloco: "necessidades", partes: (p) => [p.mercado.necessidades] },
    { orientacao: M.segmentacao, bloco: "segmentacao", partes: (p) => [p.mercado.segmentacao] },
    { orientacao: M.consumidoresPf, bloco: "consumidoresPf", partes: (p) => [p.mercado.consumidores.pf] },
    { orientacao: M.consumidoresPj, bloco: "consumidoresPj", partes: (p) => [p.mercado.consumidores.pj] },
    { orientacao: M.fornecedores, partes: (p) => [p.mercado.fornecedores] },
    { orientacao: M.concorrentes, partes: (p) => [p.mercado.concorrentes] },
  ],
  fofa: (["forcas", "fraquezas", "oportunidades", "ameacas"] as const).map((quadrante) => ({
    orientacao: E[quadrante],
    bloco: quadrante,
    partes: (p) => [p.fofa[quadrante]],
  })),
  marketing: [
    { orientacao: E.produto, bloco: "produto", partes: (p) => [p.marketing.produto] },
    { orientacao: E.preco, partes: (p) => [p.marketing.preco] },
    { orientacao: E.promocao, bloco: "promocao", partes: (p) => [p.marketing.promocao] },
    { orientacao: E.comunicacao, bloco: "comunicacao", partes: (p) => [p.marketing.comunicacao] },
    { orientacao: E.distribuicao, bloco: "distribuicao", partes: (p) => [p.marketing.distribuicao] },
    { orientacao: E.forcaVendas, bloco: "forcaVendas", partes: (p) => [p.marketing.forcaVendas] },
  ],
  operacional: [
    { orientacao: E.processo, bloco: "processo", partes: (p) => [{ ...p.operacional, layout: null }] },
    { orientacao: E.layout, bloco: "layout", partes: (p) => [p.operacional.layout] },
  ],
  "financeiro/investimentos": [
    investimento(F.construcoes, "construcoes"),
    investimento(F.maquinas, "maquinas"),
    investimento(F.moveis, "moveis"),
    investimento(F.computadores, "computadores"),
    investimento(F.taxaFranquia, "taxaFranquia"),
    investimento(F.veiculos, "veiculos"),
    investimento(F.outrosInvestimentos, "outros"),
    { orientacao: F.prazosEstoques, partes: (p) => [p.financeiro.prazosEstoques] },
  ],
  "financeiro/faturamento": [
    { orientacao: F.produtos, partes: (p) => [p.financeiro.faturamento.produtos] },
    { orientacao: F.servicos, partes: (p) => [p.financeiro.faturamento.servicos] },
  ],
  "financeiro/mao-de-obra": [
    { orientacao: F.funcionarios, partes: (p) => [p.financeiro.maoDeObra.funcionarios] },
    { orientacao: F.proLabore, partes: (p) => [{ ...p.financeiro.maoDeObra, funcionarios: null }] },
  ],
  "financeiro/custos": [
    { orientacao: F.custosFixos, partes: (p) => [{ ...p.financeiro.custosFixos, outros: null }] },
    { orientacao: F.outrosFixos, partes: (p) => [p.financeiro.custosFixos.outros] },
    { orientacao: F.comissoes, partes: (p) => [p.financeiro.outrosCustosVariaveis.comissoes] },
    { orientacao: F.cartoes, partes: (p) => [p.financeiro.outrosCustosVariaveis.cartoes] },
    { orientacao: F.inadimplencia, partes: (p) => [p.financeiro.outrosCustosVariaveis.inadimplencia] },
    { orientacao: F.outrosVariaveis, partes: (p) => [p.financeiro.outrosCustosVariaveis.outros] },
  ],
  "financeiro/tributos": [
    { orientacao: F.regime, partes: (p) => [{ ...p.financeiro.regimeTributario, atividades: null }] },
    { orientacao: F.atividades, partes: (p) => [p.financeiro.regimeTributario.atividades] },
  ],
  "financeiro/financiamento": [
    financiamento(F.finPrincipal, "principal"),
    financiamento(F.fin2, "fin2"),
    financiamento(F.fin3, "fin3"),
    financiamento(F.finOutros, "outros"),
  ],
  "financeiro/sazonalidade": [
    { orientacao: F.inicio, partes: (p) => [comecaNaCriacao(p)] },
    { orientacao: F.projecao, partes: (p) => [p.financeiro.sazonalidade] },
  ],
}

/** A primeira seção da tela em que tudo está como em um plano novo. */
export function dicaDaTela(slug: string, plano: BusinessPlan): SecaoDaTela | null {
  const padrao = planoPadrao("")
  return SECOES_DA_TELA[slug]?.find(({ partes }) => iguais(partes(padrao), partes(plano))) ?? null
}
