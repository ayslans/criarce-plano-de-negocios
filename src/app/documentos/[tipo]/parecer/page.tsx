import { ParecerDaApi } from "@/features/documentos/components/ParecerDaApi"
import { nomesDocumento, type TipoDocumento } from "@/features/documentos/tipos"
import { modoDemo } from "@/features/plano/cliente-planos"
import { ParecerDoPrototipo } from "@/features/prototipo/components/ParecerDoPrototipo"

type Props = { params: Promise<{ tipo: TipoDocumento }> }

export const generateStaticParams = () => Object.keys(nomesDocumento).map((tipo) => ({ tipo }))
export const dynamicParams = false

export const generateMetadata = async ({ params }: Props) => ({ title: `Parecer de ${nomesDocumento[(await params).tipo]} · Jornada Hard` })

export default async function Page({ params }: Props) {
  const { tipo } = await params
  return modoDemo ? <ParecerDoPrototipo key={tipo} tipo={tipo} /> : <ParecerDaApi key={tipo} tipo={tipo} />
}
