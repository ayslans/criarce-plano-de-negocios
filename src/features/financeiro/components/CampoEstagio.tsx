"use client"

import { useState } from "react"
import { useController, useFormContext, type FieldValues } from "react-hook-form"
import { estiloLeitura } from "@/components/shared/CampoFormulario"
import { useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { parseNumeroBR } from "@/lib/formatters"
import { cn } from "@/lib/utils"

type Props = { caminho: string; rotulo: string; tabIndex?: number }

const textoDe = (valor: number | "NA") => (valor === "NA" ? "NA" : String(valor).replace(".", ","))

/** Lê "NA" (não se aplica) ou um número maior ou igual a zero; qualquer outra coisa é inválida. */
const ler = (texto: string): number | "NA" | null => {
  const limpo = texto.trim().toUpperCase()
  if (limpo === "NA") return "NA"
  const numero = parseNumeroBR(limpo)
  return numero !== null && numero >= 0 ? numero : null
}

/** Estágio do mês na sazonalidade: um número de 0 em diante ou "NA". */
export function CampoEstagio({ caminho, rotulo, tabIndex }: Props) {
  const { control } = useFormContext<FieldValues>()
  const { field } = useController({ control, name: caminho })
  const leitura = useSomenteLeitura()
  const [rascunho, setRascunho] = useState<string | null>(null)
  const invalido = rascunho !== null && rascunho.trim() !== "" && ler(rascunho) === null

  const concluir = () => {
    const lido = rascunho === null || rascunho.trim() === "" ? null : ler(rascunho)
    if (lido !== null) field.onChange(lido)
    setRascunho(null)
    field.onBlur()
  }

  return (
    <input
      type="text"
      aria-label={rotulo}
      aria-invalid={invalido}
      tabIndex={tabIndex}
      autoComplete="off"
      readOnly={leitura}
      value={rascunho ?? textoDe(field.value as number | "NA")}
      onFocus={() => !leitura && setRascunho(textoDe(field.value as number | "NA"))}
      onChange={(e) => setRascunho(e.target.value)}
      onBlur={concluir}
      className={cn(
        "w-full rounded-md border border-borda bg-superficie-elevada px-3 py-2 text-right tabular-nums text-texto",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco aria-invalid:border-negativo",
        estiloLeitura,
      )}
    />
  )
}
