import { AvaliacoesDaApi } from "@/features/mentor/components/AvaliacoesDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { AvaliacoesDoPrototipo } from "@/features/prototipo/components/AvaliacoesDoPrototipo"

export const metadata = { title: "Avaliações · Jornada Hard" }

export default function Page() {
  return modoDemo ? <AvaliacoesDoPrototipo /> : <AvaliacoesDaApi />
}
