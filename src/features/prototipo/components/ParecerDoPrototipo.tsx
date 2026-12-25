"use client"

import { TelaParecer } from "@/features/documentos/components/TelaParecer"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { enderecos } from "@/features/prototipo/startups"
import type { TipoDocumento } from "@/features/prototipo/tipos"

export function ParecerDoPrototipo({ tipo }: { tipo: TipoDocumento }) {
  const { id, jornada } = useStartupAtual()
  const { situacao, pareceres } = jornada.documentos[tipo]
  const nome = jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome
  return <TelaParecer tipo={tipo} nome={nome} situacao={situacao} pareceres={pareceres.toReversed()} {...enderecos(id, tipo)} />
}
