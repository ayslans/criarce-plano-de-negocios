import { EquipeDaApi } from "@/features/equipe/components/EquipeDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { EquipeDoPrototipo } from "@/features/prototipo/components/EquipeDoPrototipo"

export const metadata = { title: "Equipe · Jornada Hard" }

export default function EquipePage() {
  return modoDemo ? <EquipeDoPrototipo /> : <EquipeDaApi />
}
