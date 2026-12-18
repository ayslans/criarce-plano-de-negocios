"use client"

import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { CamposRegime } from "@/features/financeiro/components/CamposRegime"
import { TabelaTributos } from "@/features/financeiro/components/TabelaTributos"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

export function FormularioTributos() {
  const tela = useFormularioSecao({ secao: "financeiro" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Tributos"
      introducao="Veja quanto o negócio pagaria em cada regime tributário e escolha o que melhor se encaixa."
      blocoAvaliacao="financeiro/tributos"
    >
      <CamposRegime />
      <TabelaTributos />
    </TelaFormulario>
  )
}
