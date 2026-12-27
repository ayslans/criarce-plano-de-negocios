import { StartupsDaApi } from "@/features/mentor/components/StartupsDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { StartupsDoPrototipo } from "@/features/prototipo/components/StartupsDoPrototipo"

export const metadata = { title: "Startups · Jornada Hard" }

export default function Page() {
  return modoDemo ? <StartupsDoPrototipo /> : <StartupsDaApi />
}
