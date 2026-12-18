"use client"

import { Controller, useFormContext, type FieldValues } from "react-hook-form"
import { CurrencyInput } from "@/components/shared/CurrencyInput"
import { DecimalInput, IntegerInput } from "@/components/shared/NumberInput"
import { PercentInput } from "@/components/shared/PercentInput"
import { cn } from "@/lib/utils"

/**
 * `percentual`: fração 0 a 1 (0,11 = 11%), como no domínio. `percentual100`: 0 a 100, unidade da aba PrazosEstoques;
 * a conversão para o PercentInput (que trabalha em fração) acontece só aqui, na borda da tela.
 */
export type TipoValor = "moeda" | "percentual" | "percentual100" | "inteiro" | "decimal"

type Props = {
  nome: string
  rotulo: string
  tipo: TipoValor
  ajuda?: string
  /** Em tabelas o rótulo continua existindo para leitores de tela, mas sem ocupar espaço. */
  rotuloOculto?: boolean
  tabIndex?: number
}

const arredondar = (v: number) => Math.round(v * 1e10) / 1e10

export function CampoValor({ nome, rotulo, tipo, ajuda, rotuloOculto = false, tabIndex }: Props) {
  const { control } = useFormContext<FieldValues>()
  const id = `campo-${nome.replaceAll(".", "-")}`

  return (
    <Controller
      control={control}
      name={nome}
      render={({ field, fieldState }) => {
        const valor = (field.value as number | null) ?? 0
        const descricoes = [ajuda && `${id}-ajuda`, fieldState.error && `${id}-erro`].filter(Boolean).join(" ") || undefined
        const comum = {
          id,
          name: field.name,
          ref: field.ref,
          tabIndex,
          onBlur: field.onBlur,
          "aria-invalid": Boolean(fieldState.error),
          "aria-describedby": descricoes,
        }
        return (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className={cn("text-sm font-medium text-texto", rotuloOculto && "sr-only")}>
              {rotulo}
            </label>
            {ajuda && (
              <p id={`${id}-ajuda`} className="text-sm text-texto-suave">
                {ajuda}
              </p>
            )}
            {tipo === "moeda" && <CurrencyInput {...comum} value={valor} onChange={field.onChange} />}
            {tipo === "percentual" && <PercentInput {...comum} value={valor} onChange={field.onChange} />}
            {tipo === "percentual100" && (
              <PercentInput {...comum} value={valor / 100} onChange={(v) => field.onChange(arredondar(v * 100))} />
            )}
            {tipo === "inteiro" && <IntegerInput {...comum} value={valor} onChange={field.onChange} />}
            {tipo === "decimal" && <DecimalInput {...comum} value={valor} onChange={field.onChange} />}
            {fieldState.error && (
              <p id={`${id}-erro`} role="alert" className="text-sm text-negativo">
                Informe um valor válido dentro do limite permitido.
              </p>
            )}
          </div>
        )
      }}
    />
  )
}
