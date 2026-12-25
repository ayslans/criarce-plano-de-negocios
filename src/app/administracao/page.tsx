import { AdministracaoDaApi } from "@/features/administracao/components/AdministracaoDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { AdministracaoDoPrototipo } from "@/features/prototipo/components/AdministracaoDoPrototipo"

export const metadata = { title: "Administração · Jornada Hard" }

export default function AdministracaoPage() {
  return modoDemo ? <AdministracaoDoPrototipo /> : <AdministracaoDaApi />
}
