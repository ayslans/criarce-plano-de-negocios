"use client"

import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { startupsPorNome } from "@/features/prototipo/components/TelaAvaliacoes"
import { usePrototipo } from "@/features/prototipo/store"

/** Só as startups vinculadas. "Avaliações" continua com todas. */
export function StartupsDoPrototipo() {
  const { startups: jornadas, equipes } = usePrototipo()
  const startups = startupsPorNome(jornadas)
    .filter(({ id }) => equipes[id]?.mentoria)
    .map((startup) => ({ ...startup, documentos: [{ tipo: "plano" as const, situacao: jornadas[startup.id].documentos.plano.situacao }] }))
  return <TelaStartupsMentor startups={startups} />
}
