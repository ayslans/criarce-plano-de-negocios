"use client"

import { useState } from "react"
import { useController, useFormContext, type FieldValues } from "react-hook-form"
import { estiloControle, MensagemErro, TEXTO_VALOR_INVALIDO } from "@/components/shared/CampoFormulario"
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
  const [invalido, setInvalido] = useState(false)
  const idErro = `campo-${caminho.replaceAll(".", "-")}-erro`

  const digitar = (texto: string) => {
    setRascunho(texto)
    // "N" é o começo de "NA": só vira erro se a pessoa sair do campo assim.
    setInvalido(!["", "N"].includes(texto.trim().toUpperCase()) && ler(texto) === null)
  }

  const concluir = () => {
    if (rascunho !== null && rascunho.trim() !== "") {
      const lido = ler(rascunho)
      setInvalido(lido === null)
      if (lido !== null) field.onChange(lido)
    }
    setRascunho(null)
    field.onBlur()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <input
        type="text"
        aria-label={rotulo}
        aria-invalid={invalido}
        aria-describedby={invalido ? idErro : undefined}
        tabIndex={tabIndex}
        autoComplete="off"
        readOnly={leitura}
        value={rascunho ?? textoDe(field.value as number | "NA")}
        onFocus={() => {
          if (leitura) return
          setRascunho(textoDe(field.value as number | "NA"))
          setInvalido(false)
        }}
        onChange={(e) => digitar(e.target.value)}
        onBlur={concluir}
        className={cn(estiloControle, "text-right tabular-nums")}
      />
      {invalido && <MensagemErro id={idErro}>{TEXTO_VALOR_INVALIDO}</MensagemErro>}
    </div>
  )
}
