"use client"

import { z } from "zod"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { QUADRANTES_FOFA } from "@/features/estrategico/campos-estrategico"
import { CartaoFofa } from "@/features/estrategico/components/CartaoFofa"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import type { Fofa } from "@/types/business-plan"

// useFieldArray exige objetos: cada texto vira { texto } no formulário e volta a string na seção.
type ItemFofa = { texto: string }
type FofaFormulario = Record<(typeof QUADRANTES_FOFA)[number]["nome"], ItemFofa[]>

const schemaFormulario = z.object(Object.fromEntries(QUADRANTES_FOFA.map((q) => [q.nome, z.array(z.object({ texto: z.string() }))])))

const paraFormulario = (fofa: Fofa): FofaFormulario => ({
  forcas: fofa.forcas.map((texto) => ({ texto })),
  fraquezas: fofa.fraquezas.map((texto) => ({ texto })),
  oportunidades: fofa.oportunidades.map((texto) => ({ texto })),
  ameacas: fofa.ameacas.map((texto) => ({ texto })),
})

const textosPreenchidos = (itens: ItemFofa[]) => itens.map((i) => i.texto.trim()).filter(Boolean)

const paraSecao = (v: FofaFormulario): Fofa => ({
  forcas: textosPreenchidos(v.forcas),
  fraquezas: textosPreenchidos(v.fraquezas),
  oportunidades: textosPreenchidos(v.oportunidades),
  ameacas: textosPreenchidos(v.ameacas),
})

export function FormularioFofa() {
  const tela = useFormularioSecao<"fofa", FofaFormulario>({ secao: "fofa", schemaFormulario, paraFormulario, paraSecao })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Análise FOFA"
      introducao="Forças, Fraquezas, Oportunidades e Ameaças. Liste o que enxerga hoje, sem pressa: itens curtos e objetivos funcionam melhor."
      blocoAvaliacao="fofa"
    >
      <div className="grid gap-6 md:grid-cols-2">
        {QUADRANTES_FOFA.map((q) => (
          <CartaoFofa key={q.nome} {...q} orientacao={ORIENTACOES_ESTRATEGICO[q.nome]} />
        ))}
      </div>
    </TelaFormulario>
  )
}
