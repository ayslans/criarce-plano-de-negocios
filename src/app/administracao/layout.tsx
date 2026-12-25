import type { ReactNode } from "react"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { modoDemo } from "@/features/plano/cliente-planos"

export default function AdministracaoLayout({ children }: { children: ReactNode }) {
  return modoDemo ? children : <GuardaConta tipo="criarce">{children}</GuardaConta>
}
