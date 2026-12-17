import { Suspense, type ReactNode } from "react"
import { AppShell } from "@/components/layout/AppShell"

// Progresso por etapa (0 a 100) será preenchido pelo autosave (Task 12).
const progresso: Record<number, number> = {}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AppShell progresso={progresso}>{children}</AppShell>
    </Suspense>
  )
}
