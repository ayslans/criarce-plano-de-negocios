import { TelaEntrada } from "@/features/entrada/components/TelaEntrada"
import { portfolioDaEntrada } from "@/server/portfolio"

export default async function Page() {
  return <TelaEntrada startups={await portfolioDaEntrada()} />
}
