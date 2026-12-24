"use client"

import { CheckCircle, WarningCircle } from "@phosphor-icons/react"
import Link from "next/link"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { verificarCompletude } from "@/features/plano/completude"
import { ETAPAS } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"

const slugDe = (codigo: string) => ETAPAS.flatMap((e) => e.telas).find((t) => t.codigo.startsWith(codigo))?.slug ?? ""

export function ChecklistCompletude() {
  const plano = usePlanStore((s) => s.plano)
  if (!plano) return null
  const telas = verificarCompletude(plano)

  return (
    <div className="mx-auto w-full max-w-4xl">
      <CartaoSecao titulo="Checklist de completude" descricao="Pontos que ainda faltam no plano antes do parecer.">
        {telas.length === 0 ? (
          <p className="inline-flex items-center gap-2 text-positivo">
            <CheckCircle size={20} weight="duotone" aria-hidden />
            Nenhuma pendência. O plano está completo.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {telas.map(({ codigo, tela, pendencias }) => (
              <li key={codigo} className="flex items-start gap-2">
                <WarningCircle size={20} weight="duotone" aria-hidden className="mt-0.5 shrink-0 text-alerta" />
                <div className="flex flex-col">
                  <Link href={`/planos/${plano.id}/${slugDe(codigo)}`} className="font-semibold text-link underline underline-offset-2">
                    {tela} ({codigo})
                  </Link>
                  <ul className="text-sm text-texto">
                    {pendencias.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CartaoSecao>
    </div>
  )
}
