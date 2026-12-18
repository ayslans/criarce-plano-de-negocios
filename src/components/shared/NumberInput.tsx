"use client"

import { parseNumeroBR } from "@/lib/formatters"
import { CampoNumerico, textoEditavel, type CampoNumericoProps } from "./CampoNumerico"

const exibirNumero = (v: number) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(v)

const inteiro = {
  exibir: exibirNumero,
  editar: textoEditavel,
  ler: (texto: string) => {
    const numero = parseNumeroBR(texto)
    return numero !== null && Number.isInteger(numero) ? numero : null
  },
}

const decimal = { exibir: exibirNumero, editar: textoEditavel, ler: parseNumeroBR }

/** Quantidades inteiras (dias, meses, unidades): texto com decimais é rejeitado. */
export const IntegerInput = (props: CampoNumericoProps) => <CampoNumerico {...props} conversao={inteiro} />

/** Quantidades fracionárias sem unidade monetária. */
export const DecimalInput = (props: CampoNumericoProps) => <CampoNumerico {...props} conversao={decimal} />
