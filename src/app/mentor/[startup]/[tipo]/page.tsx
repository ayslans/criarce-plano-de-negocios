import { notFound } from "next/navigation"
import { AvaliarDaApi } from "@/features/mentor/components/AvaliarDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { AvaliarDoPrototipo } from "@/features/prototipo/components/AvaliarDoPrototipo"
import { nomesDocumento, planoDaStartup, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"

type Props = { params: Promise<{ startup: string; tipo: string }> }

/** A exportação estática só gera os endereços conhecidos no build. No servidor, os ids são atendidos sob demanda. */
export const generateStaticParams = () =>
  modoDemo ? Object.keys(planoDaStartup).flatMap((startup) => Object.keys(nomesDocumento).map((tipo) => ({ startup, tipo }))) : []

export const generateMetadata = async ({ params }: Props) => ({ title: `Avaliar ${nomesDocumento[(await params).tipo as TipoDocumento] ?? "documento"} · Jornada Hard` })

export default async function Page({ params }: Props) {
  const { startup, tipo } = await params
  if (modoDemo) return <AvaliarDoPrototipo key={`${startup}-${tipo}`} startup={startup as StartupId} tipo={tipo as TipoDocumento} />
  // Os outros dois documentos chegam ao servidor na próxima entrega.
  if (tipo !== "plano") notFound()
  return <AvaliarDaApi key={startup} startup={startup} tipo={tipo} />
}
