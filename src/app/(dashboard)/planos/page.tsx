import type { Metadata } from "next"
import { DocumentosDaApi } from "@/features/documentos/components/DocumentosDaApi"
import { modoDemo } from "@/features/plano/cliente-planos"
import { DocumentosDoPrototipo } from "@/features/prototipo/components/DocumentosDoPrototipo"

export const metadata: Metadata = { title: "Meus documentos · Jornada Hard" }

export default function PlanosPage() {
  return modoDemo ? <DocumentosDoPrototipo /> : <DocumentosDaApi />
}
