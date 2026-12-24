import { TelaAvaliar } from "@/features/prototipo/components/TelaAvaliar"
import { nomesDocumento, planoDaStartup, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"

/** Um endereço por documento: `<startup>-<tipo>`. */
export const generateStaticParams = () =>
  Object.keys(planoDaStartup).flatMap((startup) => Object.keys(nomesDocumento).map((tipo) => ({ documento: `${startup}-${tipo}` })))

export const generateMetadata = async ({ params }: { params: Promise<{ documento: string }> }) => {
  const tipo = (await params).documento.split("-")[1] as TipoDocumento
  return { title: `Avaliar ${nomesDocumento[tipo]} · Jornada Hard` }
}

export default async function Page({ params }: { params: Promise<{ documento: string }> }) {
  const [startup, tipo] = (await params).documento.split("-") as [StartupId, TipoDocumento]
  return <TelaAvaliar key={`${startup}-${tipo}`} startup={startup} tipo={tipo} />
}
