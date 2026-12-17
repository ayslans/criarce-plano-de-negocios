import type { Icon } from "@phosphor-icons/react"
import { formatarPercentual } from "@/lib/formatters"
import { cn } from "@/lib/utils"

type Props = {
  titulo: string
  valor: string
  icone: Icon
  variacao?: number | null
  tom?: "neutro" | "positivo" | "negativo"
}

const corDoTom = { neutro: "text-texto", positivo: "text-positivo", negativo: "text-negativo" }

export function MetricCard({ titulo, valor, icone: Icone, variacao, tom = "neutro" }: Props) {
  const temVariacao = variacao !== undefined
  const sinal = variacao !== null && variacao !== undefined && variacao > 0 ? "+" : ""
  return (
    <div className="rounded-xl border border-borda bg-superficie p-4 transition-[transform,border-color] duration-300 ease-padrao hover:-translate-y-1 hover:border-[#2AAAE2] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="flex items-center gap-2 text-sm text-texto-suave">
        <Icone size={20} weight="duotone" aria-hidden />
        <span>{titulo}</span>
      </div>
      <p className={cn("mt-2 font-display text-2xl font-bold tabular-nums", corDoTom[tom])}>{valor}</p>
      {temVariacao && (
        <p className="mt-1 text-sm tabular-nums text-texto-suave">
          {variacao === null ? "n/d" : `${sinal}${formatarPercentual(variacao)}`}
        </p>
      )}
    </div>
  )
}
