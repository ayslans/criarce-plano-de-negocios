import { AvaliacoesDoMentor } from "@/features/mentor/components/AvaliacoesDoMentor"
import { modoDemo } from "@/features/plano/cliente-planos"
import { TelaAvaliacoes } from "@/features/prototipo/components/TelaAvaliacoes"

export const metadata = { title: "Avaliações · Jornada Hard" }

export default function Page() {
  return modoDemo ? <TelaAvaliacoes /> : <AvaliacoesDoMentor />
}
