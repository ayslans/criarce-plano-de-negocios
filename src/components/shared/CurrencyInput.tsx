"use client"

import { formatarMoeda, parseNumeroBR } from "@/lib/formatters"
import { CampoNumerico, textoEditavel, type CampoNumericoProps } from "./CampoNumerico"

const conversao = { exibir: formatarMoeda, editar: textoEditavel, ler: parseNumeroBR }

export const CurrencyInput = (props: CampoNumericoProps) => <CampoNumerico {...props} conversao={conversao} />
