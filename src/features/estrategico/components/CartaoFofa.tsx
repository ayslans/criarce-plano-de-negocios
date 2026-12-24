"use client"

import { CampoFormulario } from "@/components/shared/CampoFormulario"
import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { ListaDinamica } from "@/components/shared/ListaDinamica"
import { AssistenteSecao } from "@/features/assistente/components/AssistenteSecao"

type Props = { nome: "forcas" | "fraquezas" | "oportunidades" | "ameacas"; titulo: string; ajuda: string; orientacao: Orientacao }

export function CartaoFofa({ nome, titulo, ajuda, orientacao }: Props) {
  return (
    <CartaoSecao titulo={titulo} descricao={ajuda} orientacao={orientacao} acao={<AssistenteSecao bloco={nome} />}>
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
