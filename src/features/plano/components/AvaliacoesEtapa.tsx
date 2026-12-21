import { Fragment } from "react"
import { ETAPAS } from "@/lib/etapas"
import type { Avaliacao } from "@/types/business-plan"

/** Avaliações do consultor guardadas por bloco; aqui só as das telas da etapa. */
export function AvaliacoesEtapa({ numero, avaliacoes }: { numero: number; avaliacoes: Record<string, Avaliacao> }) {
  const etapa = ETAPAS.find((e) => e.numero === numero)
  const itens = etapa?.telas.filter((t) => avaliacoes[t.slug]) ?? []
  if (itens.length === 0) return null
  return (
    <dl className="relatorio-avaliacoes flex flex-wrap gap-x-6 gap-y-1 text-sm">
      {itens.map((t) => (
        <Fragment key={t.slug}>
          <dt className="text-texto-suave">Avaliação do consultor, {t.nome}</dt>
          <dd className="font-semibold text-texto">{avaliacoes[t.slug]}</dd>
        </Fragment>
      ))}
    </dl>
  )
}
