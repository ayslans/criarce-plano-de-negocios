"use client"

import { useState, type ComponentProps } from "react"
import { estiloLeitura } from "@/components/shared/CampoFormulario"
import { useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { cn } from "@/lib/utils"

export type CampoNumericoProps = Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: number
  onChange: (v: number) => void
}

type Conversao = {
  /** texto exibido fora de foco */
  exibir: (v: number) => string
  /** texto editável em foco */
  editar: (v: number) => string
  /** texto digitado para o valor do modelo */
  ler: (texto: string) => number | null
}

export function CampoNumerico({ value, onChange, onFocus, onBlur, className, conversao, ...props }: CampoNumericoProps & { conversao: Conversao }) {
  const [rascunho, setRascunho] = useState<string | null>(null)
  const [invalido, setInvalido] = useState(false)
  const emFoco = rascunho !== null
  const leitura = useSomenteLeitura()

  const digitar = (texto: string) => {
    setRascunho(texto)
    setInvalido(texto.trim() !== "" && conversao.ler(texto) === null)
  }

  const concluir = () => {
    const lido = rascunho === null || rascunho.trim() === "" ? null : conversao.ler(rascunho)
    if (lido !== null) onChange(lido)
    setRascunho(null)
  }

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      readOnly={leitura}
      aria-invalid={invalido || props["aria-invalid"] === true}
      value={emFoco ? rascunho : conversao.exibir(value)}
      onFocus={(e) => {
        if (leitura) return
        setRascunho(conversao.editar(value))
        setInvalido(false)
        onFocus?.(e)
      }}
      onChange={(e) => digitar(e.target.value)}
      onBlur={(e) => {
        concluir()
        onBlur?.(e)
      }}
      className={cn(
        "min-h-11 w-full rounded-lg border border-borda bg-superficie-elevada px-3 py-2 text-right text-base tabular-nums text-texto",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco",
        "aria-invalid:border-negativo",
        estiloLeitura,
        className,
      )}
    />
  )
}

export const textoEditavel = (v: number) => String(v).replace(".", ",")

