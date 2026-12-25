import type { ReactNode } from "react"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { modoDemo } from "@/features/plano/cliente-planos"

export default function EquipeLayout({ children }: { children: ReactNode }) {
  return modoDemo ? children : <GuardaConta tipo="startup">{children}</GuardaConta>
}
