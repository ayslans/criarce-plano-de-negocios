"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { formatarMoeda } from "@/lib/formatters"
import { usePlanStore } from "@/stores/usePlanStore"

const CABECALHOS = ["Mês", "Juros", "Amortização", "Prestação", "Saldo devedor"]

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
      <div className="tabela-coluna-fixa max-h-96 overflow-auto">
        <table className="w-full border-separate border-spacing-0 text-sm tabular-nums">
          <caption className="sr-only">Amortização do financiamento principal</caption>
          <thead>
            <tr>
              {CABECALHOS.map((c) => (
                <th key={c} scope="col" className="sticky top-0 border-b border-borda bg-superficie px-2 py-2 text-right font-semibold text-texto first:text-left">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.mes}>
                <th scope="row" className="border-b border-borda px-2 py-1.5 text-left font-medium text-texto">
                  {l.mes}
                </th>
                {[l.juros, l.amortizacao, l.prestacao, l.saldo].map((v, i) => (
                  <td key={CABECALHOS[i + 1]} className="border-b border-borda px-2 py-1.5 text-right text-texto">
                    {formatarMoeda(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </CartaoSecao>
  )
}
