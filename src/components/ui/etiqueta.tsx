import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

const TONS = {
  neutro: "border-borda bg-fundo text-texto",
  info: "border-link bg-fundo text-texto",
  marca: "border-azul-logo bg-azul-logo text-grafite",
  alerta: "border-alerta bg-fundo text-alerta",
  aceito: "border-texto bg-texto text-fundo",
}

export function Etiqueta({ tom = "neutro", children }: { tom?: keyof typeof TONS; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", TONS[tom])}>{children}</span>
}
