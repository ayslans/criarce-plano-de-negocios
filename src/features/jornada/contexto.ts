import { createContext, useContext } from "react"
import type { Avanco } from "@/features/jornada/avanco"
import type { LeituraJornada, MudancaJornada } from "@/features/jornada/tipos"

export type FonteJornada = LeituraJornada & {
  salvar: (mudanca: MudancaJornada) => Promise<void>
  abrirFase: (slug: string) => { href: string; onClick?: () => void }
  /** Nulo enquanto não for lido. */
  avanco: Avanco | null
  falhaDoAvanco?: { tentando: boolean; tentar: () => void }
}

export const ContextoJornada = createContext<FonteJornada | null>(null)

export function useJornada(): FonteJornada {
  const fonte = useContext(ContextoJornada)
  if (!fonte) throw new Error("useJornada só vale dentro de ContextoJornada")
  return fonte
}
