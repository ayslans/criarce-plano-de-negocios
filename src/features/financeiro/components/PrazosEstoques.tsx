"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { CampoValor } from "@/components/shared/CampoValor"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"

/** PrazosEstoques: os percentuais ficam em 0 a 100 no domínio e são convertidos na borda pelo CampoValor. */
export function PrazosEstoques() {
  return (
    <CartaoSecao
      titulo="Prazos e estoques"
      orientacao={ORIENTACOES_FINANCEIRO.prazosEstoques}
      descricao="Quanto das vendas e das compras acontece a prazo, em quantos dias, e quanto tempo o estoque leva para girar."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoValor nome="prazosEstoques.percentualPrazoVenda" rotulo="Vendas a prazo (% das vendas)" tipo="percentual100" />
        <CampoValor nome="prazosEstoques.diasPrazoVenda" rotulo="Prazo médio de recebimento (dias)" tipo="inteiro" />
        <CampoValor nome="prazosEstoques.percentualPrazoCompra" rotulo="Compras a prazo (% das compras)" tipo="percentual100" />
        <CampoValor nome="prazosEstoques.diasPrazoCompra" rotulo="Prazo médio de pagamento (dias)" tipo="inteiro" />
        <CampoValor nome="prazosEstoques.diasEstoque" rotulo="Estoque médio (dias)" tipo="inteiro" />
        <CampoValor nome="prazosEstoques.estoqueInicial" rotulo="Estoque inicial" tipo="moeda" />
      </div>
    </CartaoSecao>
  )
}
