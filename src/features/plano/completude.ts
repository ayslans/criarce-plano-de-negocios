import { ETAPAS } from "@/lib/etapas"
import type { BusinessPlan } from "@/types/business-plan"

export type Pendencia = { codigo: string; tela: string; pendencias: string[] }

/**
 * Regra de completude (consistente com as telas):
 * - Campo obrigatório é o que o formulário exige para avançar. Hoje só o "Resumo do negócio" (T1.02,
 *   `sumarioObrigatorio` em FormularioSumario); os schemas de persistência são permissivos de propósito.
 * - Tabela financeira precisa de ao menos uma linha: investimento (algum item), faturamento
 *   (algum produto ou serviço) e custos (algum custo fixo informado, nomeado ou em "outros").
 */

const telaDe = (codigo: string) => ETAPAS.flatMap((e) => e.telas).find((t) => t.codigo.startsWith(codigo))
const nomeDaTela = (codigo: string) => telaDe(codigo)?.nome ?? codigo

/** O que falta no plano, com o endereço da tela em que se resolve. */
export const faltasDoPlano = (plano: BusinessPlan) =>
  verificarCompletude(plano).map(({ codigo, tela, pendencias }) => ({
    nome: `${tela}: ${pendencias.join(", ")}`,
    href: `/planos/${plano.id}/${telaDe(codigo)?.slug}`,
  }))

const temInvestimento = ({ investimentoFixo }: BusinessPlan["financeiro"]) =>
  Object.values(investimentoFixo).some((grupo) => grupo.itens.length > 0)

const temFaturamento = ({ faturamento }: BusinessPlan["financeiro"]) =>
  faturamento.produtos.length + faturamento.servicos.length > 0

const temCusto = ({ custosFixos: { outros, ...fixos } }: BusinessPlan["financeiro"]) =>
  outros.length > 0 || Object.values(fixos).some((valor) => valor > 0)

export function verificarCompletude(plano: BusinessPlan): Pendencia[] {
  const { financeiro } = plano
  const verificacoes: [string, string, boolean][] = [
    ["T1.02", "Resumo do negócio", plano.sumario.resumoNegocio.trim() !== ""],
    ["T5.01", "Ao menos um item de investimento", temInvestimento(financeiro)],
    ["T5.03", "Ao menos um produto ou serviço no faturamento", temFaturamento(financeiro)],
    ["T5.05", "Ao menos um custo fixo", temCusto(financeiro)],
  ]
  return verificacoes
    .filter(([, , completo]) => !completo)
    .map(([codigo, pendencia]) => ({ codigo, tela: nomeDaTela(codigo), pendencias: [pendencia] }))
}
