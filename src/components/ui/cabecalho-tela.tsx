import { Info } from "@phosphor-icons/react"
import type { ReactNode } from "react"

type Props = {
  documento: string
  situacao?: ReactNode
  titulo: string
  introducao: string
  dica?: string
  nivel?: "h1" | "h2"
}

export function CabecalhoTela({ documento, situacao, titulo, introducao, dica, nivel: Titulo = "h1" }: Props) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-texto-suave">{documento}</span>
        {situacao}
      </div>
      <Titulo className="titulo-destaque text-2xl text-balance sm:text-3xl">{titulo}</Titulo>
      <p className="text-sm text-texto-suave">{introducao}</p>
      {dica && (
        <p className="flex items-start gap-1.5 text-sm text-texto-suave print:hidden">
          <Info size={18} weight="bold" aria-hidden className="mt-px shrink-0" />
          {dica}
        </p>
      )}
    </header>
  )
}
