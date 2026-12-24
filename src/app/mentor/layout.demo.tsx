import type { ReactNode } from "react"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"

export default function MentorLayout({ children }: { children: ReactNode }) {
  return <GuardaPrototipo papel="mentor">{children}</GuardaPrototipo>
}
