import { MontarListaDaApi } from "@/features/lista/components/MontarListaDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { MontarListaDoPrototipo } from "@/features/prototipo/components/MontarListaDoPrototipo"
import { planoDaStartup, type StartupId } from "@/features/prototipo/tipos"

type Props = { params: Promise<{ startup: string }> }

export const metadata = { title: "Lista de Compras · Jornada Hard" }

/** A exportação estática só gera os endereços conhecidos no build. No servidor, os ids são atendidos sob demanda. */
export const generateStaticParams = () => (modoDemo ? Object.keys(planoDaStartup).map((startup) => ({ startup })) : [])

export default async function Page({ params }: Props) {
  const { startup } = await params
  return modoDemo ? <MontarListaDoPrototipo key={startup} startup={startup as StartupId} /> : <MontarListaDaApi key={startup} startup={startup} />
}
