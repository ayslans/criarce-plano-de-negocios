"use client"

import { useId, useState, type ComponentProps } from "react"
import { estiloInvalido, estiloLeitura, MensagemErro, TEXTO_VALOR_INVALIDO } from "@/components/shared/CampoFormulario"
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

/** Começo de um número, como "-" ou "1.2": só vira erro se a pessoa sair do campo assim. */
const INCOMPLETO = /^-?[\d.]*,?$/

/** Mostra o próprio erro logo abaixo do campo, tanto do texto digitado quanto do formulário. */
export function CampoNumerico({ value, onChange, onFocus, onBlur, className, conversao, ...props }: CampoNumericoProps & { conversao: Conversao }) {
  const [rascunho, setRascunho] = useState<string | null>(null)
  const [invalido, setInvalido] = useState(false)
  const emFoco = rascunho !== null
  const leitura = useSomenteLeitura()
  const idGerado = useId()
  const id = props.id ?? idGerado
  const comErro = invalido || props["aria-invalid"] === true

  const digitar = (texto: string) => {
    setRascunho(texto)
    setInvalido(texto.trim() !== "" && conversao.ler(texto) === null && !INCOMPLETO.test(texto.trim()))
  }

  const concluir = () => {
    if (rascunho !== null && rascunho.trim() !== "") {
      const lido = conversao.ler(rascunho)
      setInvalido(lido === null)
      if (lido !== null) onChange(lido)
    }
    setRascunho(null)
  }

  return (
    <>
      <input
        {...props}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        readOnly={leitura}
        aria-invalid={comErro}
        aria-describedby={[props["aria-describedby"], comErro && `${id}-erro`].filter(Boolean).join(" ") || undefined}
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
          estiloInvalido,
          estiloLeitura,
          className,
        )}
      />
      {comErro && <MensagemErro id={`${id}-erro`}>{TEXTO_VALOR_INVALIDO}</MensagemErro>}
    </>
  )
}

export const textoEditavel = (v: number) => String(v).replace(".", ",")

