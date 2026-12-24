import type { ReactNode } from "react"
import { Etiqueta } from "@/components/ui/etiqueta"

type Props = { numero: number; titulo: string; resumo: string; verificacao?: string; children?: ReactNode }

/** Item de uma lista ordenada: o número do hexágono é visual, a ordem vem do <ol>. */
export function CartaoFase({ numero, titulo, resumo, verificacao, children }: Props) {
  return (
    <li className="flex flex-col items-start gap-2 rounded-card border border-borda bg-superficie p-5">
      <div className="flex w-full items-center justify-between gap-2">
        <span aria-hidden className="[filter:drop-shadow(-2px_1px_0_var(--azul-logo))_drop-shadow(2px_-1px_0_var(--vermelho-logo))]">
          <span className="grid h-12 w-11 place-items-center bg-grafite font-extrabold tabular-nums text-white [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)]">
            {numero}
          </span>
        </span>
        {verificacao && <Etiqueta tom="info">{verificacao}</Etiqueta>}
      </div>
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="text-sm text-texto-suave">{resumo}</p>
      {children && <div className="mt-auto">{children}</div>}
    </li>
  )
}
