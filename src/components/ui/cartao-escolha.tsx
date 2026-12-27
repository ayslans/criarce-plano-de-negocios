import { Check, type Icon } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { Etiqueta } from "@/components/ui/etiqueta"
import { cn } from "@/lib/utils"

type Props = {
  etiqueta: string
  Icone: Icon
  titulo: string
  descricao: string
  itens: readonly string[]
  atual?: boolean
  children: ReactNode
}

export function CartaoEscolha({ etiqueta, Icone, titulo, descricao, itens, atual = false, children }: Props) {
  return (
    <article
      className={cn(
        "flex flex-col items-start gap-3 rounded-card border border-borda bg-superficie p-5 transition-colors duration-300 ease-padrao hover:border-link",
        atual && "border-texto shadow-halo",
      )}
    >
      <div className="flex flex-wrap gap-2">
        <Etiqueta>{etiqueta}</Etiqueta>
        {atual && <Etiqueta tom="marca">Trilha atual</Etiqueta>}
      </div>
      <Icone size={20} weight="duotone" aria-hidden className="text-link" />
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="text-sm text-texto-suave">{descricao}</p>
      <ul className="mb-1 flex flex-col gap-2 text-sm">
        {itens.map((item) => (
          <li key={item} className="flex gap-2">
            <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-link" />
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-auto w-full">{children}</div>
    </article>
  )
}
