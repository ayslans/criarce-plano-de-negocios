import type { ReactNode } from "react"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"

export default function DocumentosLayout({ children }: { children: ReactNode }) {
  return <GuardaPrototipo papel="startup">{children}</GuardaPrototipo>
}
