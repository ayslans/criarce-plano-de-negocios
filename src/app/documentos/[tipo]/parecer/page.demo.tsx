import { TelaParecer } from "@/features/prototipo/components/TelaParecer"
import type { TipoDocumento } from "@/features/prototipo/tipos"

export const generateStaticParams = () => ["plano", "requisitos", "levantamento"].map((tipo) => ({ tipo }))

export default async function Page({ params }: { params: Promise<{ tipo: TipoDocumento }> }) {
  const { tipo } = await params
  return <TelaParecer key={tipo} tipo={tipo} />
}
