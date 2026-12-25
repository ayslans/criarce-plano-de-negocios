import { LevarQuemEntrou } from "@/features/conta/LevarQuemEntrou"
import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { dadosDaEntrada } from "@/features/entrada/dados-entrada"
import { embaralharPortfolio } from "@/features/entrada/embaralhar"
import { modoDemo } from "@/features/plano/cliente-planos"

export const metadata = { title: "Acesso do mentor · Jornada Hard" }

export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  // Na demonstração a exportação é estática: ler searchParams quebraria o build.
  const erro = modoDemo ? undefined : (await searchParams).erro
  const { comEmail, startups } = await dadosDaEntrada()
  return (
    <>
      {!modoDemo && <LevarQuemEntrou />}
      <TelaEntrada perfil="mentor" erro={erro} comEmail={comEmail} startups={embaralharPortfolio(startups)} />
    </>
  )
}
