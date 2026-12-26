import { Check } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { Etiqueta } from "@/components/ui/etiqueta"
import { Hexagono } from "@/components/ui/hexagono"

type Situacao = "proximo" | "concluida"
type Props = { numero: number; titulo: string; resumo: string; verificacao?: string; situacao?: Situacao; children?: ReactNode }

const ETIQUETAS: Record<Situacao, ReactNode> = {
  proximo: <Etiqueta tom="marca">Próximo passo</Etiqueta>,
  concluida: (
    <Etiqueta tom="aceito">
      <Check size={12} weight="bold" aria-hidden />
      Concluída
    </Etiqueta>
  ),
}

/** Item de uma lista ordenada: o número do hexágono é visual, a ordem vem do <ol>. */
export function CartaoFase({ numero, titulo, resumo, verificacao, situacao, children }: Props) {
  return (
    <li className="flex flex-col items-start gap-2 rounded-card border border-borda bg-superficie p-5">
      <div className="flex w-full items-center justify-between gap-2">
        <Hexagono>{numero}</Hexagono>
        {situacao ? ETIQUETAS[situacao] : verificacao && <Etiqueta tom="info">{verificacao}</Etiqueta>}
      </div>
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="text-sm text-texto-suave">{resumo}</p>
      {children && <div className="mt-auto">{children}</div>}
    </li>
  )
}
