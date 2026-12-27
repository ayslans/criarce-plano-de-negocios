import { RelatorioDaApi } from "@/features/documentos/components/RelatorioDaApi"
import { SECOES, type TipoDeTexto } from "@/features/documentos/secoes"
import { nomesDocumento } from "@/features/documentos/tipos"
import { modoDemo } from "@/features/plano/cliente-planos"
import { RelatorioDoPrototipo } from "@/features/prototipo/components/RelatorioDoPrototipo"

type Props = { params: Promise<{ tipo: TipoDeTexto }> }

/** O relatório do Plano de Negócios fica em `/planos`. */
export const generateStaticParams = () => Object.keys(SECOES).map((tipo) => ({ tipo }))
export const dynamicParams = false

// O navegador usa o título da aba como nome sugerido do PDF.
export const generateMetadata = async ({ params }: Props) => ({ title: `${nomesDocumento[(await params).tipo]} · CriarCE` })

export default async function Page({ params }: Props) {
  const { tipo } = await params
  return modoDemo ? <RelatorioDoPrototipo key={tipo} tipo={tipo} /> : <RelatorioDaApi key={tipo} tipo={tipo} />
}
