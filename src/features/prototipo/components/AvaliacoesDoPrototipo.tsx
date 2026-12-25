"use client"

import { TelaAvaliacoes } from "@/features/mentor/components/TelaAvaliacoes"
import { documentosPara, startupsPorNome } from "@/features/prototipo/startups"
import { usePrototipo } from "@/features/prototipo/store"

export function AvaliacoesDoPrototipo() {
  const jornadas = usePrototipo((s) => s.startups)
  return <TelaAvaliacoes startups={startupsPorNome(jornadas).map((startup) => ({ ...startup, documentos: documentosPara(jornadas[startup.id]) }))} />
}
