"use client"

import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { Footer } from "@/components/layout/Footer"
import { Sidebar } from "@/components/layout/Sidebar"
import { Topbar } from "@/components/layout/Topbar"
import { WizardNavigation } from "@/components/layout/WizardNavigation"
import { analisarCaminho } from "@/lib/etapas"

type Props = { children: ReactNode; progresso: Record<number, number> }

export function AppShell({ children, progresso }: Props) {
  const { planId, slug } = analisarCaminho(usePathname())
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar planId={planId} slug={slug} progresso={progresso} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar slug={slug} />
        <main className="flex-1 p-6">{children}</main>
        <WizardNavigation slug={slug} planId={planId} />
        <Footer />
      </div>
    </div>
  )
}
