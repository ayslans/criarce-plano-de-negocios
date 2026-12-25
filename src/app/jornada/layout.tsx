import type { ReactNode } from "react"
import { GuardaConta } from "@/features/conta/GuardaConta"
import { JornadaDaConta } from "@/features/jornada/components/JornadaDaConta"
import { modoDemo } from "@/features/plano/cliente-planos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"
import { JornadaDoPrototipo } from "@/features/prototipo/components/JornadaDoPrototipo"

export default function JornadaLayout({ children }: { children: ReactNode }) {
  if (!modoDemo)
    return (
      <GuardaConta tipo="startup">
        <JornadaDaConta>{children}</JornadaDaConta>
      </GuardaConta>
    )
  return (
    <GuardaPrototipo papel="startup">
      <JornadaDoPrototipo>{children}</JornadaDoPrototipo>
    </GuardaPrototipo>
  )
}
