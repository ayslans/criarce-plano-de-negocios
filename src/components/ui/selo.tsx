import { Check } from "@phosphor-icons/react"
import { Hexagono } from "@/components/ui/hexagono"

/** A conquista de uma fase concluída. */
export function Selo({ nome, texto }: { nome: string; texto: string }) {
  return (
    <div className="flex items-center gap-4">
      <Hexagono tom="azul">
        <Check size={20} weight="bold" />
      </Hexagono>
      <div className="min-w-0">
        <strong>{nome}</strong>
        <p className="text-sm text-texto-suave">{texto}</p>
      </div>
    </div>
  )
}
