import { modoDemo } from "@/features/plano/cliente-planos"
import { ListaPlanos } from "@/features/plano/ListaPlanos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"
import { TelaDocumentos } from "@/features/prototipo/components/TelaDocumentos"

export default function PlanosPage() {
  if (!modoDemo) return <ListaPlanos />

  return (
    <GuardaPrototipo papel="startup">
      <TelaDocumentos />
    </GuardaPrototipo>
  )
}
