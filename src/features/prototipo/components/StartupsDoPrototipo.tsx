"use client"

import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { nomeStartup } from "@/features/prototipo/components/TelaAvaliacoes"
import { usePrototipo } from "@/features/prototipo/store"
import { planoDaStartup, type StartupId } from "@/features/prototipo/tipos"

/** As duas situações da tela, como na API: iniciado o plano, a etapa em que ele está não aparece aqui. */
export function StartupsDoPrototipo() {
  const jornadas = usePrototipo((s) => s.startups)
  const startups = (Object.keys(planoDaStartup) as StartupId[]).map((id) => {
    const situacao = jornadas[id].documentos.plano.situacao === "nao-iniciado" ? ("nao-iniciado" as const) : ("em-preenchimento" as const)
    return { id, nome: nomeStartup(id, jornadas[id]), documentos: [{ tipo: "plano" as const, situacao }] }
  })
  return <TelaStartupsMentor startups={startups.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))} />
}
