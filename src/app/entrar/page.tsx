import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { embaralharPortfolio } from "@/features/entrada/embaralhar"
import { portfolioDaEntrada } from "@/server/portfolio"

// Embaralhada a cada requisição no servidor: a ordem chega pronta e a hidratação não diverge.
export default async function Page() {
  return <TelaEntrada startups={embaralharPortfolio(await portfolioDaEntrada())} />
}
