"use client"

import type { ReactNode } from "react"
import { useFieldArray, useFormContext, type FieldValues } from "react-hook-form"
import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { EditableTable, type ColunaTabela } from "@/components/shared/EditableTable"
import type { LinhaTotal } from "@/components/shared/TabelaTotais"

type Props = {
  /** Caminho do array no formulário (itens são objetos). */
  caminho: string
  titulo: string
  descricao?: string
  orientacao: Orientacao
  colunas: readonly ColunaTabela[]
  nomeLinha: string
  rotuloAdicionar: string
  novaLinha: () => object
  max: number
  /** Subtotais já calculados pelo motor. */
  rodape?: readonly LinhaTotal[]
  /** Campos extras do cartão, acima da tabela. */
  children?: ReactNode
}

/** Cartão com uma lista editável (`useFieldArray`) em EditableTable; base das telas de entrada financeira. */
export function CartaoTabela({ caminho, titulo, descricao, orientacao, colunas, nomeLinha, rotuloAdicionar, novaLinha, max, rodape, children }: Props) {
  const { control } = useFormContext<FieldValues>()
  const linhas = useFieldArray({ control, name: caminho })
  return (
    <CartaoSecao titulo={titulo} descricao={descricao} orientacao={orientacao}>
      {children}
      <EditableTable
        nome={caminho}
        rotuloTabela={titulo}
        colunas={colunas}
        linhas={linhas}
        nomeLinha={nomeLinha}
        rotuloAdicionar={rotuloAdicionar}
        novaLinha={novaLinha}
        max={max}
        textoVazio="Nenhum item adicionado."
        rodape={rodape}
      />
    </CartaoSecao>
  )
}
