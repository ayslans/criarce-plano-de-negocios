"use client"

import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import { CampoValor } from "@/components/shared/CampoValor"
import type { ColunaTabela } from "@/components/shared/EditableTable"
import { CartaoTabela } from "@/features/financeiro/components/CartaoTabela"

type Props = {
  chave: string
  titulo: string
  descricao?: string
  orientacao: Orientacao
  nomeLinha: string
  rotuloAdicionar: string
  max: number
  /** Só "Outros" tem taxa de depreciação por item; os demais grupos têm uma taxa única. */
  taxaPorItem?: boolean
}

const COLUNAS: readonly ColunaTabela[] = [
  { chave: "descricao", rotulo: "Descrição", tipo: "texto" },
  { chave: "valor", rotulo: "Valor", tipo: "moeda" },
]

const COLUNAS_COM_TAXA: readonly ColunaTabela[] = [...COLUNAS, { chave: "taxaDepreciacao", rotulo: "Depreciação anual", tipo: "percentual" }]

/** Um grupo de InvestFixo: tabela de itens e, nos grupos com taxa única, a taxa de depreciação anual. */
export function GrupoInvestimento({ chave, titulo, descricao, orientacao, nomeLinha, rotuloAdicionar, max, taxaPorItem = false }: Props) {
  const base = `investimentoFixo.${chave}`
  return (
    <CartaoTabela
      caminho={`${base}.itens`}
      titulo={titulo}
      descricao={descricao}
      orientacao={orientacao}
      colunas={taxaPorItem ? COLUNAS_COM_TAXA : COLUNAS}
      nomeLinha={nomeLinha}
      rotuloAdicionar={rotuloAdicionar}
      novaLinha={() => ({ descricao: "", valor: 0, ...(taxaPorItem && { taxaDepreciacao: 0 }) })}
      max={max}
    >
      {!taxaPorItem && <CampoValor nome={`${base}.taxaDepreciacao`} rotulo={`Depreciação anual, ${titulo}`} tipo="percentual" />}
    </CartaoTabela>
  )
}
