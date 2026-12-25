import { BarraJornada } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { EquipeDaApi } from "@/features/equipe/components/EquipeDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"

export const metadata = { title: "Equipe · Jornada Hard" }

export default function EquipePage() {
  if (!modoDemo) return <EquipeDaApi />
  return (
    <>
      <BarraJornada variante="startup" />
      {/* Sem CORPO_TELA: texto exportado por módulo de cliente não chega como string a um componente de servidor. */}
      <main className="mx-auto grid w-full max-w-[1120px] gap-2 px-4 py-5 sm:p-8">
        <TituloTela>Equipe</TituloTela>
        <p>Esta tela faz parte do app com servidor.</p>
      </main>
    </>
  )
}
