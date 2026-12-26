import { EnvioDaApi } from "@/features/documentos/components/EnvioDaApi"
import { nomesDocumento, type TipoDocumento } from "@/features/documentos/tipos"
import { modoDemo } from "@/features/plano/cliente-planos"
import { EnvioDoPrototipo } from "@/features/prototipo/components/EnvioDoPrototipo"

type Props = { params: Promise<{ tipo: TipoDocumento }> }

/** O servidor só tem o plano. Os outros dois documentos chegam na próxima entrega, e até lá o endereço deles não existe. */
export const generateStaticParams = () => (modoDemo ? Object.keys(nomesDocumento) : ["plano"]).map((tipo) => ({ tipo }))
export const dynamicParams = false

export const generateMetadata = async ({ params }: Props) => ({ title: `Enviar ${nomesDocumento[(await params).tipo]} · Jornada Hard` })

export default async function Page({ params }: Props) {
  const { tipo } = await params
  return modoDemo ? <EnvioDoPrototipo key={tipo} tipo={tipo} /> : <EnvioDaApi />
}
