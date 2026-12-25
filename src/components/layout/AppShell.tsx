"use client"

import { usePathname } from "next/navigation"
import { useRef, type ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { BotaoTopo } from "@/components/layout/BotaoTopo"
import { Footer } from "@/components/layout/Footer"
import { MenuMovel } from "@/components/layout/MenuMovel"
import { Sidebar } from "@/components/layout/Sidebar"
import { Topbar } from "@/components/layout/Topbar"
import { WizardNavigation } from "@/components/layout/WizardNavigation"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { modoDemo } from "@/features/plano/cliente-planos"
import { AvisosConflito } from "@/features/plano/components/AvisoConflito"
import { useProgresso } from "@/features/plano/hooks"
import { analisarCaminho } from "@/lib/etapas"
import { situacaoNaTela, usePlanStore } from "@/stores/usePlanStore"
import { useSalvarTela } from "@/stores/useSalvarTela"

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { planId, slug } = analisarCaminho(pathname)
  const progresso = useProgresso()
  const estado = usePlanStore(situacaoNaTela)
  const salvoEm = usePlanStore((s) => s.salvoEm)
  const aoSalvar = useSalvarTela((s) => s.aoSalvar)
  const planoAberto = usePlanStore((s) => Boolean(planId) && s.plano?.id === planId)

  const conteudo = useRef<HTMLDivElement>(null)

  // No protótipo, a lista vira "Meus documentos", que traz a própria barra e o próprio <main>.
  if (modoDemo && !planId) return children

  if (!planId)
    return (
      <div className="flex min-h-dvh flex-col">
        <BarraJornada variante="startup" atual="documentos" />
        <main className={CORPO_TELA}>{children}</main>
        <Footer />
        <BotaoTopo />
      </div>
    )

  return (
    <div className="flex min-h-dvh lg:flex-row print:block">
      <Sidebar planId={planId} slug={slug} progresso={progresso} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar planId={planId} slug={slug} menu={<MenuMovel planId={planId} slug={slug} progresso={progresso} />} />
        {planoAberto && (
          <div className="flex justify-end px-4 pt-3 sm:px-6 print:hidden">
            <SaveStatus estado={estado} salvoEm={salvoEm} />
          </div>
        )}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8 print:max-w-none print:p-0">
          {/* Fora da chave: o aviso segue o mesmo entre as telas do plano, e não é anunciado de novo. */}
          {planoAberto && <AvisosConflito id={planId} aoResolver={() => conteudo.current?.focus()} />}
          {/* A chave pela rota reinicia a entrada do conteúdo a cada troca de tela (700 ms). */}
          <div key={pathname} ref={conteudo} tabIndex={-1} className="entrar-tela">
            {children}
          </div>
        </main>
        <WizardNavigation slug={slug} planId={planId} aoSalvar={aoSalvar ?? undefined} />
        <Footer />
      </div>
      <BotaoTopo />
    </div>
  )
}
