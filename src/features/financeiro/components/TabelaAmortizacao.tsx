"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { Tabela } from "@/components/ui/tabela"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { formatarMoeda } from "@/lib/formatters"
import { usePlanStore } from "@/stores/usePlanStore"

const COLUNAS = [
  { titulo: "Mês" },
  { titulo: "Juros", numero: true },
  { titulo: "Amortização", numero: true },
  { titulo: "Prestação", numero: true },
  { titulo: "Saldo devedor", numero: true },
] as const

/** Tabela do financiamento principal (Financiamento!C21:F80) até o último mês do prazo; vem do motor. */
export function TabelaAmortizacao() {
  const tabela = usePlanStore((s) => s.resultado?.financiamento.tabela)
  const prazo = usePlanStore((s) => s.plano?.financeiro.financiamentos.principal.prazo ?? 0)
  const linhas = (tabela ?? []).filter((l) => l.mes <= prazo)
  if (linhas.length === 0) return null

  return (
    <CartaoSecao
      titulo="Tabela de amortização"
      descricao="Evolução mensal do financiamento principal, com a carência já considerada."
      orientacao={ORIENTACOES_FINANCEIRO.amortizacao}
    >
      {/* O cabeçalho fixo leva sombra no lugar do fio, que não acompanha a rolagem com bordas unidas. */}
      <div className="max-h-96 overflow-y-auto [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:bg-superficie [&_thead_th]:shadow-[inset_0_-1px_0_var(--borda)]">
        <Tabela
          nome="Amortização do financiamento principal"
          colunas={COLUNAS}
          linhas={linhas.map((l) => ({
            id: String(l.mes),
            celulas: [l.mes, formatarMoeda(l.juros), formatarMoeda(l.amortizacao), formatarMoeda(l.prestacao), formatarMoeda(l.saldo)],
          }))}
        />
      </div>
    </CartaoSecao>
  )
}
