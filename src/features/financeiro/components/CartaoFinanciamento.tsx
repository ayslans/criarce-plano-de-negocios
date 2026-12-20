"use client"

import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import { CampoValor, type TipoValor } from "@/components/shared/CampoValor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"

type Campo = { chave: string; rotulo: string; tipo: TipoValor }

type Props = {
  /** Chave em `financiamentos`: principal, fin2, fin3 ou outros. */
  chave: string
  titulo: string
  descricao?: string
  orientacao: Orientacao
  campos: readonly Campo[]
  /** Complementa o nome acessível para distinguir campos de mesmo rótulo entre financiamentos. */
  sufixo?: string
}

export function CartaoFinanciamento({ chave, titulo, descricao, orientacao, campos, sufixo }: Props) {
  return (
    <CartaoSecao titulo={titulo} descricao={descricao} orientacao={orientacao}>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map((c) => (
          <CampoValor key={c.chave} nome={`financiamentos.${chave}.${c.chave}`} rotulo={sufixo ? `${c.rotulo}, ${sufixo}` : c.rotulo} tipo={c.tipo} />
        ))}
      </div>
    </CartaoSecao>
  )
}
