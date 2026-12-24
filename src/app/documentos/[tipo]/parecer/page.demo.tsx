import { TelaParecer } from "@/features/prototipo/components/TelaParecer"
import { nomesDocumento, type TipoDocumento } from "@/features/prototipo/tipos"

export const generateStaticParams = () => ["plano", "requisitos", "levantamento"].map((tipo) => ({ tipo }))

export const generateMetadata = async ({ params }: { params: Promise<{ tipo: TipoDocumento }> }) => {
  const { tipo } = await params
  return { title: `Parecer de ${nomesDocumento[tipo]} · Jornada Hard` }
}

export default async function Page({ params }: { params: Promise<{ tipo: TipoDocumento }> }) {
  const { tipo } = await params
  return <TelaParecer key={tipo} tipo={tipo} />
}
