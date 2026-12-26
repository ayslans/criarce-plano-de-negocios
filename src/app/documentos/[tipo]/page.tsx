import { PreenchimentoDaApi } from "@/features/documentos/components/PreenchimentoDaApi"
import { SECOES, type TipoDeTexto } from "@/features/documentos/secoes"
import { nomesDocumento } from "@/features/documentos/tipos"
import { modoDemo } from "@/features/plano/cliente-planos"
import { PreenchimentoDoPrototipo } from "@/features/prototipo/components/PreenchimentoDoPrototipo"

type Props = { params: Promise<{ tipo: TipoDeTexto }> }

/** O Plano de Negócios tem as próprias telas, em `/planos`. */
export const generateStaticParams = () => Object.keys(SECOES).map((tipo) => ({ tipo }))
export const dynamicParams = false

export const generateMetadata = async ({ params }: Props) => ({ title: `${nomesDocumento[(await params).tipo]} · Jornada Hard` })

export default async function Page({ params }: Props) {
  const { tipo } = await params
  return modoDemo ? <PreenchimentoDoPrototipo key={tipo} tipo={tipo} /> : <PreenchimentoDaApi key={tipo} tipo={tipo} />
}
