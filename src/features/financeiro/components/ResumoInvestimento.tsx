"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { TabelaTotais } from "@/components/shared/TabelaTotais"
import { usePlanStore } from "@/stores/usePlanStore"

/** Totais de investimento vindos do motor (`resultado.investimento`). */
export function ResumoInvestimento() {
  const investimento = usePlanStore((s) => s.resultado?.investimento)
  if (!investimento) return null
  return (
    <CartaoSecao titulo="Resumo do investimento">
      <TabelaTotais
        rotulo="Totais do investimento"
        linhas={[
          { rotulo: "Total investimento fixo", valor: investimento.totalFixo },
          { rotulo: "Estoque inicial", valor: investimento.estoqueInicial },
          { rotulo: "Capital de giro", valor: investimento.capitalGiro },
          { rotulo: "Investimento total", valor: investimento.investimentoTotal },
          { rotulo: "Depreciação mensal", valor: investimento.depreciacaoMensal },
        ]}
      />
    </CartaoSecao>
  )
}
