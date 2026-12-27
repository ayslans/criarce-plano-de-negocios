import { Check } from "@phosphor-icons/react"
import type { ComponentProps } from "react"
import { Etiqueta } from "@/components/ui/etiqueta"
import type { Situacao } from "@/features/prototipo/tipos"

const SITUACOES: Record<Situacao, { texto: string; tom: ComponentProps<typeof Etiqueta>["tom"] }> = {
  "nao-iniciado": { texto: "Não iniciado", tom: "neutro" },
  "em-preenchimento": { texto: "Em preenchimento", tom: "info" },
  "em-avaliacao": { texto: "Em avaliação", tom: "marca" },
  ajustes: { texto: "Ajustes solicitados", tom: "alerta" },
  aceito: { texto: "Aceito", tom: "aceito" },
}

export function EtiquetaSituacao({ situacao }: { situacao: Situacao }) {
  const { texto, tom } = SITUACOES[situacao]
  return (
    <Etiqueta tom={tom}>
      {situacao === "aceito" && <Check size={12} weight="bold" aria-hidden />}
      {texto}
    </Etiqueta>
  )
}
