"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { temProgresso } from "@/features/plano/progresso"
import { ETAPAS, telaPorSlug } from "@/lib/etapas"
import { cn } from "@/lib/utils"

type Props = { planId: string; slug: string; progresso: Record<number, number> }

/** Barras começam vazias e preenchem depois da primeira pintura (700 ms, desligado com movimento reduzido). */
function usePreencherAoAbrir() {
  const [pronto, setPronto] = useState(false)
  useEffect(() => {
    const quadro = requestAnimationFrame(() => setPronto(true))
    return () => cancelAnimationFrame(quadro)
  }, [])
  return pronto
}

export function MenuEtapas({ planId, slug, progresso, aoNavegar }: Props & { aoNavegar?: () => void }) {
  const atual = telaPorSlug(slug)?.etapa.numero
  const pronto = usePreencherAoAbrir()
  return (
    <nav aria-label="Etapas do plano">
      <ol className="flex flex-col gap-1">
        {ETAPAS.map((etapa) => {
          const percentual = progresso[etapa.numero] ?? 0
          return (
            <li key={etapa.numero}>
              <Link
                href={`/planos/${planId}/${etapa.telas[0].slug}`}
                onClick={aoNavegar}
                aria-current={etapa.numero === atual ? "step" : undefined}
                className={cn(
                  "relative block min-h-11 rounded-xl px-3 py-2.5 transition-colors duration-150 ease-padrao hover:bg-superficie-elevada",
                  etapa.numero === atual && "bg-superficie-elevada font-semibold",
                )}
              >
                {etapa.numero === atual && <span aria-hidden className="absolute inset-y-2.5 left-0 w-1 rounded-full bg-vermelho-logo print:hidden" />}
                <span className="text-sm">{etapa.numero}. {etapa.nome}</span>
                {temProgresso(etapa) && (
                  <span
                    role="progressbar"
                    aria-label={`Progresso da etapa ${etapa.nome}`}
                    aria-valuenow={percentual}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-borda/30"
                  >
                    <span
                      className="block h-full rounded-full bg-destaque transition-[width] duration-700 ease-padrao"
                      style={{ width: `${pronto ? percentual : 0}%` }}
                    />
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Menu lateral fixo a partir de 1024 px; abaixo disso o MenuMovel assume. */
export function Sidebar({ planId, slug, progresso }: Props) {
  return (
    <aside className="hidden w-64 shrink-0 flex-col gap-4 border-r border-borda bg-superficie p-4 lg:sticky lg:top-0 lg:flex lg:h-dvh print:hidden">
      {planId && <MenuEtapas planId={planId} slug={slug} progresso={progresso} />}
      <div className="mt-auto">
        <ThemeToggle />
      </div>
    </aside>
  )
}
