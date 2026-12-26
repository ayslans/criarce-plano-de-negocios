"use client"

import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { documentosPara, startupsPorNome } from "@/features/prototipo/startups"
import { usePrototipo } from "@/features/prototipo/store"

/** Só as startups vinculadas. "Avaliações" continua com todas. */
export function StartupsDoPrototipo() {
  const { startups: jornadas, equipes, listas } = usePrototipo()
  const startups = startupsPorNome(jornadas)
    .filter(({ id }) => equipes[id]?.mentoria)
    .map((startup) => ({ ...startup, documentos: documentosPara(jornadas[startup.id]), listaEnviadaEm: listas[startup.id].envios.at(0)?.enviadaEm ?? null }))
  return <TelaStartupsMentor startups={startups} />
}
