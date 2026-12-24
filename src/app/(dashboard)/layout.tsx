import { Suspense, type ReactNode } from "react"
import { AppShell } from "@/components/layout/AppShell"
import { modoDemo } from "@/features/plano/cliente-planos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const casca = <AppShell>{children}</AppShell>
  return <Suspense fallback={null}>{modoDemo ? <GuardaPrototipo papel="startup">{casca}</GuardaPrototipo> : casca}</Suspense>
}
