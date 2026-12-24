"use client"

import { z } from "zod"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { AssistenteSecao } from "@/features/assistente/components/AssistenteSecao"
import { CAMPOS_SUMARIO } from "@/features/estrategico/campos-estrategico"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

// O resumo é exigido só para avançar; o rascunho em branco continua sendo salvo.
const sumarioObrigatorio = z.looseObject({
  resumoNegocio: z.string().trim().min(1, "Descreva o seu negócio em poucas linhas."),
})

export function FormularioSumario() {
  const tela = useFormularioSecao({ secao: "sumario", schemaFormulario: sumarioObrigatorio })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Sumário executivo"
      introducao="Uma visão geral do plano em uma página. Preencha o resumo e, se quiser, complemente com os demais dados."
      blocoAvaliacao="sumario"
    >
      <CartaoSecao titulo="Visão geral do negócio" orientacao={ORIENTACOES_ESTRATEGICO.sumario} acao={<AssistenteSecao bloco="sumario" />}>
        <GrupoCampos campos={CAMPOS_SUMARIO} />
      </CartaoSecao>
    </TelaFormulario>
  )
}
