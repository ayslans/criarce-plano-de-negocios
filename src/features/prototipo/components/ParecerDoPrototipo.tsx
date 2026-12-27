"use client"

import { TelaParecer } from "@/features/documentos/components/TelaParecer"
import { FASES } from "@/features/jornada/fases"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { avancoDe, enderecos } from "@/features/prototipo/startups"
import type { TipoDocumento } from "@/features/prototipo/tipos"

export function ParecerDoPrototipo({ tipo }: { tipo: TipoDocumento }) {
  const { id, jornada, equipe, conclusoes } = useStartupAtual()
  const { situacao, pareceres } = jornada.documentos[tipo]
  const nome = jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome
  const fase = FASES.findIndex(({ documento }) => documento === tipo)
  const selo = avancoDe(jornada, equipe, conclusoes).fases[fase]?.selo
  return <TelaParecer tipo={tipo} nome={nome} situacao={situacao} pareceres={pareceres.toReversed()} selo={selo} {...enderecos(id, tipo)} />
}
