"use client"

import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { BotaoTopo } from "@/components/layout/BotaoTopo"
import { Footer } from "@/components/layout/Footer"
import { MenuMovel } from "@/components/layout/MenuMovel"
import { Sidebar } from "@/components/layout/Sidebar"
import { Topbar } from "@/components/layout/Topbar"
import { WizardNavigation } from "@/components/layout/WizardNavigation"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { modoDemo } from "@/features/plano/cliente-planos"
import { useProgresso } from "@/features/plano/hooks"
import { analisarCaminho } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { planId, slug } = analisarCaminho(pathname)
  const progresso = useProgresso()
  const estadoStore = usePlanStore((s) => s.estadoSalvamento)
  const rascunhoInvalido = usePlanStore((s) => s.rascunhoInvalido)
  const estado = rascunhoInvalido ? "erro" : estadoStore
  const salvoEm = usePlanStore((s) => s.salvoEm)
  const aoSalvar = useSalvarTela((s) => s.aoSalvar)
  const planoAberto = usePlanStore((s) => Boolean(planId) && s.plano?.id === planId)

  // No protótipo, a lista vira "Meus documentos", que traz a própria barra e o próprio <main>.
  if (modoDemo && !planId) return children

  return (
    <div className="flex min-h-dvh lg:flex-row print:block">
      {/* Na lista de planos não há etapas: a barra lateral e a gaveta do celular somem. */}
      {planId && <Sidebar planId={planId} slug={slug} progresso={progresso} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar planId={planId} slug={slug} menu={planId && <MenuMovel planId={planId} slug={slug} progresso={progresso} />} />
        {planoAberto && (
          <div className="flex justify-end px-4 pt-3 sm:px-6 print:hidden">
            <SaveStatus estado={estado} salvoEm={salvoEm} />
          </div>
        )}
        {/* A chave pela rota reinicia a entrada do conteúdo a cada troca de tela (700 ms). */}
        <main key={pathname} className="entrar-tela mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8 print:max-w-none print:p-0">
          {children}
        </main>
        {planId && <WizardNavigation slug={slug} planId={planId} aoSalvar={aoSalvar ?? undefined} />}
        <Footer />
      </div>
      <BotaoTopo />
    </div>
  )
}
