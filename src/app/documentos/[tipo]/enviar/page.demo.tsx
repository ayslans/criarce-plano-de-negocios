import { TelaEnvio } from "@/features/prototipo/components/TelaEnvio"
import { nomesDocumento, type TipoDocumento } from "@/features/prototipo/tipos"

export const generateStaticParams = () => ["plano", "requisitos", "levantamento"].map((tipo) => ({ tipo }))

export const generateMetadata = async ({ params }: { params: Promise<{ tipo: TipoDocumento }> }) => {
  const { tipo } = await params
  return { title: `Enviar ${nomesDocumento[tipo]} · Jornada Hard` }
}

export default async function Page({ params }: { params: Promise<{ tipo: TipoDocumento }> }) {
  const { tipo } = await params
  return <TelaEnvio key={tipo} tipo={tipo} />
}
