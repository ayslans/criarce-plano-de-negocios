import type { Metadata } from "next"
import { Relatorio } from "@/features/plano/components/Relatorio"

// O navegador usa o título da aba como nome sugerido do PDF.
export const metadata: Metadata = { title: "Plano de Negócios · CriarCE" }

export default function Page() {
  return <Relatorio />
}
