import type { ReactNode } from "react"
import { PlanoCarregado } from "@/features/plano/components/PlanoCarregado"
import { IDS_DEMO, modoDemo } from "@/features/plano/cliente-planos"
import { PlanoDoPrototipo } from "@/features/prototipo/components/FaixaDocumento"
import { planoDaStartup } from "@/features/prototipo/tipos"

/**
 * A exportação estática (GitHub Pages) só gera páginas para ids conhecidos no build: os slots da demonstração
 * e os planos das startups de teste.
 * No servidor normal outros ids continuam atendidos sob demanda.
 */
export function generateStaticParams() {
  const ids = modoDemo ? [...IDS_DEMO, ...Object.values(planoDaStartup)] : IDS_DEMO
  return ids.map((id) => ({ id }))
}

export default function PlanoLayout({ children }: { children: ReactNode }) {
  if (!modoDemo) return <PlanoCarregado>{children}</PlanoCarregado>

  return (
    <PlanoDoPrototipo>
      <PlanoCarregado>{children}</PlanoCarregado>
    </PlanoDoPrototipo>
  )
}