import { Suspense, type ReactNode } from "react"
import { AppShell } from "@/components/layout/AppShell"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { modoDemo } from "@/features/plano/cliente-planos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const casca = <AppShell>{children}</AppShell>
  // Sem CORPO_TELA: texto exportado por módulo de cliente não chega como string a um componente de servidor.
  const carregando = <p role="status" className="p-4 text-texto-suave sm:p-8">Carregando</p>
  return <Suspense fallback={carregando}>{modoDemo ? <GuardaPrototipo papel="startup">{casca}</GuardaPrototipo> : <GuardaConta tipo="startup">{casca}</GuardaConta>}</Suspense>
}
