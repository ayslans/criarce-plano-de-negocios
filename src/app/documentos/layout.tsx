import type { ReactNode } from "react"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { modoDemo } from "@/features/plano/cliente-planos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"

export default function DocumentosLayout({ children }: { children: ReactNode }) {
  return modoDemo ? <GuardaPrototipo papel="startup">{children}</GuardaPrototipo> : <GuardaConta tipo="startup">{children}</GuardaConta>
}
