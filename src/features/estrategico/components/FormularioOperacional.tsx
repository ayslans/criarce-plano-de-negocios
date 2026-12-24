"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { AssistenteSecao } from "@/features/assistente/components/AssistenteSecao"
import { CAMPOS_LAYOUT, CAMPOS_PROCESSO } from "@/features/estrategico/campos-estrategico"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

export function FormularioOperacional() {
  const tela = useFormularioSecao({ secao: "operacional" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Plano operacional"
      introducao="Como o negócio funcionará na prática: capacidade, rotina da equipe e organização do espaço."
      blocoAvaliacao="operacional"
    >
      <CartaoSecao titulo="Processo operacional" orientacao={ORIENTACOES_ESTRATEGICO.processo} acao={<AssistenteSecao bloco="processo" />}>
        <GrupoCampos campos={CAMPOS_PROCESSO} />
      </CartaoSecao>
      <CartaoSecao titulo="Layout" orientacao={ORIENTACOES_ESTRATEGICO.layout} acao={<AssistenteSecao bloco="layout" />} descricao="Organização física do espaço de trabalho e de atendimento.">
        <GrupoCampos campos={CAMPOS_LAYOUT} prefixo="layout" />
      </CartaoSecao>
    </TelaFormulario>
  )
}
