import { BarraJornada } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { AdministracaoDaApi } from "@/features/administracao/components/AdministracaoDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"

export const metadata = { title: "Administração · Jornada Hard" }

export default function AdministracaoPage() {
  if (!modoDemo) return <AdministracaoDaApi />
  return (
    <>
      <BarraJornada variante="criarce" atual="administracao" />
      {/* Sem CORPO_TELA: texto exportado por módulo de cliente não chega como string a um componente de servidor. */}
      <main className="mx-auto grid w-full max-w-[1120px] gap-2 px-4 py-5 sm:p-8">
        <TituloTela>Administração</TituloTela>
        <p>Esta tela faz parte do app com servidor.</p>
      </main>
    </>
  )
}
