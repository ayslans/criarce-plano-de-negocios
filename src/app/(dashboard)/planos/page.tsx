import type { Metadata } from "next"
import { modoDemo } from "@/features/plano/cliente-planos"
import { ListaPlanos } from "@/features/plano/ListaPlanos"
import { TelaDocumentos } from "@/features/prototipo/components/TelaDocumentos"

export const metadata: Metadata = modoDemo ? { title: "Meus documentos · Jornada Hard" } : {}

export default function PlanosPage() {
  return modoDemo ? <TelaDocumentos /> : <ListaPlanos />
}
