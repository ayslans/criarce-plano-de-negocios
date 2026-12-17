"use client"

import { formatarPercentual, parseNumeroBR } from "@/lib/formatters"
import { CampoNumerico, textoEditavel, type CampoNumericoProps } from "./CampoNumerico"

const arredondar = (v: number) => Math.round(v * 1e10) / 1e10

const conversao = {
  exibir: (v: number) => formatarPercentual(v),
  editar: (v: number) => textoEditavel(arredondar(v * 100)),
  ler: (texto: string) => {
    const numero = parseNumeroBR(texto)
    return numero === null ? null : arredondar(numero / 100)
  },
}

/** `value` e `onChange` trabalham em fração (0.125 = 12,5%). */
export const PercentInput = (props: CampoNumericoProps) => <CampoNumerico {...props} conversao={conversao} />
