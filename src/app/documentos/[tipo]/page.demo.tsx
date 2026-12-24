import { TelaPreenchimento } from "@/features/prototipo/components/TelaPreenchimento"

export const generateStaticParams = () => ["requisitos", "levantamento"].map((tipo) => ({ tipo }))

export default async function Page({ params }: { params: Promise<{ tipo: "requisitos" | "levantamento" }> }) {
  const { tipo } = await params
  return <TelaPreenchimento key={tipo} tipo={tipo} />
}
