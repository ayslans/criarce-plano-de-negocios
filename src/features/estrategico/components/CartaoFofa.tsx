"use client"

import { CampoFormulario } from "@/components/shared/CampoFormulario"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { ListaDinamica } from "@/components/shared/ListaDinamica"

type Props = { nome: string; titulo: string; ajuda: string }

export function CartaoFofa({ nome, titulo, ajuda }: Props) {
  return (
    <CartaoSecao titulo={titulo} descricao={ajuda}>
      <ListaDinamica
        nome={nome}
        novoItem={() => ({ texto: "" })}
        rotuloAdicionar={`Adicionar item em ${titulo}`}
        rotuloRemover={(i) => `Remover item ${i + 1} de ${titulo}`}
        textoVazio="Nenhum item ainda."
        renderItem={(i) => <CampoFormulario nome={`${nome}.${i}.texto`} rotulo={`${titulo}, item ${i + 1}`} rotuloOculto />}
      />
    </CartaoSecao>
  )
}
