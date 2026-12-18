"use client"

import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { Footer } from "@/components/layout/Footer"
import { Sidebar } from "@/components/layout/Sidebar"
import { Topbar } from "@/components/layout/Topbar"
import { WizardNavigation } from "@/components/layout/WizardNavigation"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { useProgresso } from "@/features/plano/hooks"
import { analisarCaminho } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"

export function AppShell({ children }: { children: ReactNode }) {
  const { planId, slug } = analisarCaminho(usePathname())
  const progresso = useProgresso()
  const estadoStore = usePlanStore((s) => s.estadoSalvamento)
  const rascunhoInvalido = usePlanStore((s) => s.rascunhoInvalido)
  const estado = rascunhoInvalido ? "erro" : estadoStore
  const salvoEm = usePlanStore((s) => s.salvoEm)
  const aoSalvar = useSalvarTela((s) => s.aoSalvar)
  const planoAberto = usePlanStore((s) => Boolean(planId) && s.plano?.id === planId)

  return (
    <div className="flex min-h-screen flex-col md:flex-row print:block">
      <Sidebar planId={planId} slug={slug} progresso={progresso} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar slug={slug} />
        {planoAberto && (
          <div className="flex justify-end px-6 pt-3 print:hidden">
            <SaveStatus estado={estado} salvoEm={salvoEm} />
          </div>
        )}
        <main className="flex-1 p-6 print:p-0">{children}</main>
        {planId && <WizardNavigation slug={slug} planId={planId} aoSalvar={aoSalvar ?? undefined} />}
        <Footer />
      </div>
    </div>
  )
}



