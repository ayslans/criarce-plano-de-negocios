import { ListaDaApi } from "@/features/lista/components/ListaDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { ListaDoPrototipo } from "@/features/prototipo/components/ListaDoPrototipo"

export const metadata = { title: "Lista de Compras · Jornada Hard" }

export default function Page() {
  return modoDemo ? <ListaDoPrototipo /> : <ListaDaApi />
}
