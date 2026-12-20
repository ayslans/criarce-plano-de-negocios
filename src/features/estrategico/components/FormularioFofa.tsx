"use client"

import { z } from "zod"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { CartaoFofa } from "@/features/estrategico/components/CartaoFofa"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import type { Fofa } from "@/types/business-plan"

const QUADRANTES = [
  { nome: "forcas", titulo: "Forças", ajuda: "O que o seu negócio faz melhor do que os concorrentes. Pense em equipe, localização, preço e relacionamento." },
  { nome: "fraquezas", titulo: "Fraquezas", ajuda: "O que ainda precisa melhorar dentro do negócio, como recursos, experiência ou processos." },
  { nome: "oportunidades", titulo: "Oportunidades", ajuda: "Fatores externos favoráveis: tendências de consumo, mudanças no mercado ou parcerias possíveis." },
  { nome: "ameacas", titulo: "Ameaças", ajuda: "Fatores externos que podem atrapalhar, como novos concorrentes, regras e mudanças na economia." },
] as const

// useFieldArray exige objetos: cada texto vira { texto } no formulário e volta a string na seção.
type ItemFofa = { texto: string }
type FofaFormulario = Record<(typeof QUADRANTES)[number]["nome"], ItemFofa[]>

const schemaFormulario = z.object(Object.fromEntries(QUADRANTES.map((q) => [q.nome, z.array(z.object({ texto: z.string() }))])))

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
        {QUADRANTES.map((q) => (
          <CartaoFofa key={q.nome} {...q} orientacao={ORIENTACOES_ESTRATEGICO[q.nome]} />
        ))}
      </div>
    </TelaFormulario>
  )
}
