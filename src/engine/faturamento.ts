import type { Financeiro } from "@/types/business-plan"
import { soma } from "./soma"

export interface Faturamento {
  faturamento: number
  cmv: number
  cds: number
  produtos: number
  servicos: number
}

const custoTotal = (itens: Financeiro["faturamento"]["produtos"]) => soma(itens.map((i) => i.custoUnitario * i.quantidade))
const vendaTotal = (itens: Financeiro["faturamento"]["produtos"]) => soma(itens.map((i) => i.quantidade * i.preco))

/** Faturamento!D120, D192 (CMV, CDS), G120, G192 (F9:F10) e Faturamento!F11 (nome `Faturamento`). */
export function calcularFaturamento(f: Financeiro): Faturamento {
  const { produtos, servicos } = f.faturamento
  const totalProdutos = vendaTotal(produtos)
  const totalServicos = vendaTotal(servicos)
  return {
    faturamento: totalProdutos + totalServicos,
    cmv: custoTotal(produtos),
    cds: custoTotal(servicos),
    produtos: totalProdutos,
    servicos: totalServicos,
  }
}
