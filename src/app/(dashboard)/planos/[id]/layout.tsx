import type { ReactNode } from "react"
import { PlanoCarregado } from "@/features/plano/components/PlanoCarregado"
import { IDS_DEMO, modoDemo } from "@/features/plano/cliente-planos"
import { PlanoDoPrototipo } from "@/features/prototipo/components/FaixaDocumento"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"
import { planoDaStartup } from "@/features/prototipo/tipos"

/**
 * A exportação estática (GitHub Pages) só gera páginas para ids conhecidos no build: os slots da demonstração
 * e os planos das startups de teste.
 * No servidor normal outros ids continuam atendidos sob demanda.
 */
export function generateStaticParams() {
  return [...IDS_DEMO, ...Object.values(planoDaStartup)].map((id) => ({ id }))
}

export default function PlanoLayout({ children }: { children: ReactNode }) {
  if (!modoDemo) return <PlanoCarregado>{children}</PlanoCarregado>

  return (
    <GuardaPrototipo papel="startup">
      <PlanoDoPrototipo>
        <PlanoCarregado>{children}</PlanoCarregado>
      </PlanoDoPrototipo>
    </GuardaPrototipo>
  )
}