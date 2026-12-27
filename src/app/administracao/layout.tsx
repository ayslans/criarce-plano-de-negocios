import type { ReactNode } from "react"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { modoDemo } from "@/features/plano/cliente-planos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"

export default function AdministracaoLayout({ children }: { children: ReactNode }) {
  return modoDemo ? <GuardaPrototipo papel="criarce">{children}</GuardaPrototipo> : <GuardaConta tipo="criarce">{children}</GuardaConta>
}
