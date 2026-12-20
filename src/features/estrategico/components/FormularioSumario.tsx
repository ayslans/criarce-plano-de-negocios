"use client"

import { z } from "zod"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { CampoDef } from "@/components/shared/CampoFormulario"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

// O resumo é exigido só para avançar; o rascunho em branco continua sendo salvo.
const sumarioObrigatorio = z.looseObject({
  resumoNegocio: z.string().trim().min(1, "Descreva o seu negócio em poucas linhas."),
})

const CAMPOS: readonly CampoDef[] = [
  {
    nome: "resumoNegocio",
    rotulo: "Resumo do negócio (obrigatório)",
    ajuda: "Conte em poucas linhas o que o negócio oferece, para quem e por que ele vale a pena.",
    tipo: "area",
  },
  {
    nome: "dadosEmpresarios",
    rotulo: "Dados dos empreendedores",
    ajuda: "Nome, formação, experiência e o papel de cada sócio no negócio.",
    tipo: "area",
  },
  { nome: "setor", rotulo: "Setor de atividade", ajuda: "Comércio, indústria, serviços ou agropecuária, e o ramo específico." },
  { nome: "formaJuridica", rotulo: "Forma jurídica", ajuda: "Por exemplo MEI, Sociedade Limitada ou Empresário Individual." },
  {
    nome: "fontesRecursos",
    rotulo: "Fontes de recursos",
    ajuda: "De onde virá o dinheiro para abrir o negócio: recursos próprios, sócios ou financiamento.",
    tipo: "area",
  },
]

export function FormularioSumario() {
  const tela = useFormularioSecao({ secao: "sumario", schemaFormulario: sumarioObrigatorio })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Sumário executivo"
      introducao="Uma visão geral do plano em uma página. Preencha o resumo e, se quiser, complemente com os demais dados."
      blocoAvaliacao="sumario"
    >
      <CartaoSecao titulo="Visão geral do negócio" orientacao={ORIENTACOES_ESTRATEGICO.sumario}>
        <GrupoCampos campos={CAMPOS} />
      </CartaoSecao>
    </TelaFormulario>
  )
}
