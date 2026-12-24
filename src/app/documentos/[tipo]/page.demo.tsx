import { TelaPreenchimento } from "@/features/prototipo/components/TelaPreenchimento"
import { nomesDocumento, type TipoDocumento } from "@/features/prototipo/tipos"

export const generateStaticParams = () => ["requisitos", "levantamento"].map((tipo) => ({ tipo }))

export const generateMetadata = async ({ params }: { params: Promise<{ tipo: TipoDocumento }> }) => {
  const { tipo } = await params
  return { title: `${nomesDocumento[tipo]} · Jornada Hard` }
}

export default async function Page({ params }: { params: Promise<{ tipo: "requisitos" | "levantamento" }> }) {
  const { tipo } = await params
  return <TelaPreenchimento key={tipo} tipo={tipo} />
}
