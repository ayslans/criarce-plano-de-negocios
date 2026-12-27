"use client"

import type { ReactNode } from "react"
import { ContextoJornada, type FonteJornada } from "@/features/jornada/contexto"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { avancoDe } from "@/features/prototipo/startups"
import { escolherTrilha, iniciarPlano, salvarPerfil } from "@/features/prototipo/store"
import { planoDaStartup } from "@/features/prototipo/tipos"

export function JornadaDoPrototipo({ children }: { children: ReactNode }) {
  const { id, jornada, equipe, conclusoes } = useStartupAtual()
  const { perfil, trilha } = jornada

  const fonte: FonteJornada = {
    jornada: perfil && { perfil, trilha },
    nomeSugerido: null,
    equipe: equipe && perfil && { startup: perfil.startup, cidade: perfil.cidade, trilha },
    async salvar(mudanca) {
      if ("perfil" in mudanca) salvarPerfil(id, { ...mudanca.perfil, ...perfil, ...mudanca.alterados })
      else escolherTrilha(id, mudanca.trilha)
    },
    avanco: avancoDe(jornada, equipe, conclusoes),
    abrirFase: (slug) => ({
      href: `/planos/${planoDaStartup[id]}/${slug}`,
      // Ler o relatório não é começar a preencher.
      onClick: slug === "relatorio" ? undefined : () => iniciarPlano(id),
    }),
  }
  return <ContextoJornada value={fonte}>{children}</ContextoJornada>
}
