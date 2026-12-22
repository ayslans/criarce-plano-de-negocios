import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { embaralharPortfolio } from "@/features/entrada/embaralhar"
import { modoDemo } from "@/features/plano/cliente-planos"
import { lerConfigAuth } from "@/server/auth/config"
import { portfolioDaEntrada } from "@/server/portfolio"

// Embaralhada a cada requisição no servidor: a ordem chega pronta e a hidratação não diverge.
export default async function Page({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  // Na demonstração a exportação é estática: ler searchParams quebraria o build.
  const erro = modoDemo ? undefined : (await searchParams).erro
  const comEmail = !modoDemo && Boolean(lerConfigAuth()?.resendApiKey)
  return <TelaEntrada erro={erro} comEmail={comEmail} startups={embaralharPortfolio(await portfolioDaEntrada())} />
}
