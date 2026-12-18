import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

type Props = { numero: number; nome: string; primeira?: boolean; children: ReactNode }

/** Uma etapa do relatório; cada uma começa em página nova na impressão. */
export function EtapaRelatorio({ numero, nome, primeira = false, children }: Props) {
  return (
    <section aria-labelledby={`etapa-${numero}`} className={cn("flex flex-col gap-4", !primeira && "print:break-before-page")}>
      <h2 id={`etapa-${numero}`} className="border-b border-borda pb-2 font-heading text-xl font-bold text-texto">
        Etapa {numero} · {nome}
      </h2>
      {children}
    </section>
  )
}
