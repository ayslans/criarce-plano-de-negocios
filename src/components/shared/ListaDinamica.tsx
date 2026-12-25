"use client"

import { Plus, Trash } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { useFieldArray, useFormContext, type FieldValues } from "react-hook-form"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { Button } from "@/components/ui/button"

type Props = {
  /** Caminho do array no formulário; os itens precisam ser objetos (limitação do useFieldArray). */
  nome: string
  novoItem: () => object
  renderItem: (indice: number) => ReactNode
  rotuloAdicionar: string
  rotuloRemover: (indice: number) => string
  textoVazio?: string
  max?: number
}

export function ListaDinamica({ nome, novoItem, renderItem, rotuloAdicionar, rotuloRemover, textoVazio, max }: Props) {
  const { control } = useFormContext<FieldValues>()
  const { fields, append, remove } = useFieldArray({ control, name: nome })
  const salvarRascunho = useSalvarRascunho()
  const leitura = useSomenteLeitura()
  const cheia = max !== undefined && fields.length >= max

  const adicionar = () => {
    append(novoItem())
    salvarRascunho()
  }
  const remover = (indice: number) => {
    remove(indice)
    salvarRascunho()
  }

  return (
    <div className="flex flex-col gap-3">
      {fields.length === 0 && textoVazio && <p className="text-sm text-texto-suave">{textoVazio}</p>}
      {fields.map((campo, indice) => (
        <div key={campo.id} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{renderItem(indice)}</div>
          <Button type="button" variant="outline" size="icon" disabled={leitura} aria-label={rotuloRemover(indice)} onClick={() => remover(indice)}>
            <Trash size={18} aria-hidden />
          </Button>
        </div>
      ))}
      <div>
        <Button type="button" variant="outline" size="sm" disabled={cheia || leitura} onClick={adicionar}>
          <Plus size={14} aria-hidden />
          {rotuloAdicionar}
        </Button>
      </div>
    </div>
  )
}
