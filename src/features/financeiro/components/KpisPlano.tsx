import { Clock, CurrencyCircleDollar, Percent, Scales, TrendUp, Wallet } from "@phosphor-icons/react"
import type { ResultadoPlano } from "@/engine"
import { MetricCard } from "@/components/shared/MetricCard"
import { formatarMoeda, formatarPercentual } from "@/lib/formatters"

const MESES_POR_ANO = 12

export const exibirPayback = (meses: number | string) => (typeof meses === "number" ? `${meses} ${meses === 1 ? "mês" : "meses"}` : meses)

export function KpisPlano({ resultado }: { resultado: ResultadoPlano }) {
  const { dre, indicadores } = resultado
  const lucroAnual = formatarMoeda(dre.resultadoLiquido * MESES_POR_ANO)
  const equilibrio = indicadores.pontoEquilibrio.operacionalMensal
  return (
    <section aria-label="Indicadores principais" className="flex flex-col gap-2">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard titulo="Investimento total" valor={formatarMoeda(indicadores.investimentoTotal)} icone={Wallet} />
        <MetricCard titulo="Faturamento anual" valor={formatarMoeda(dre.receita * MESES_POR_ANO)} icone={CurrencyCircleDollar} />
        <MetricCard titulo="Lucro líquido" valor={lucroAnual} icone={TrendUp} tom={lucroAnual.startsWith("-") ? "negativo" : "neutro"} />
        <MetricCard
          titulo="Ponto de equilíbrio"
          valor={equilibrio === null ? "n/d" : `${formatarMoeda(equilibrio)} por mês`}
          icone={Scales}
        />
        <MetricCard titulo="Payback" valor={exibirPayback(indicadores.paybackFinal)} icone={Clock} />
        <MetricCard titulo="TIR" valor={indicadores.tir === null ? "Inferior a zero" : formatarPercentual(indicadores.tir)} icone={Percent} />
      </div>
      <p className="text-sm text-texto-suave">
        Faturamento e lucro anuais são o valor mensal do DRE multiplicado por 12. Ponto de equilíbrio operacional, em receita mensal.
      </p>
    </section>
  )
}

