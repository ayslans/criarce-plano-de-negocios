"use client"

import { useState } from "react"
import { TelaEquipe } from "@/features/equipe/components/TelaEquipe"
import type { AcoesEquipe, Equipe, LeituraEquipe } from "@/features/equipe/tipos"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { nomeStartup } from "@/features/prototipo/startups"
import { acoesConvite } from "@/features/prototipo/convites"
import { BRUNA } from "@/features/prototipo/dados-iniciais"
import { criarEquipe, deixarEquipe, mudarColega, usePrototipo } from "@/features/prototipo/store"
import { nomesDocumento, type EquipeDaStartup, type Jornada, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"

function lerEquipe(id: StartupId, startup: string, { perfil }: Jornada, { colega }: EquipeDaStartup): Equipe {
  const representante = colega !== "representante"
  const voce = { id, nome: perfil?.nome ?? null, email: null, funcao: perfil?.papel ?? null, papel: representante ? ("representante" as const) : ("integrante" as const), voce: true }
  return {
    id,
    startup,
    situacao: colega ? "formada" : "em-formacao",
    representante,
    pessoas: colega ? [voce, { ...BRUNA, email: null, papel: colega, voce: false }] : [voce],
    convites: representante ? [] : null,
    emailConfigurado: true,
  }
}

export function EquipeDoPrototipo() {
  const { id, jornada, equipe } = useStartupAtual()
  // No app, quem cria, sai ou desfaz recarrega a página. Aqui a tela recomeça, para não dizer a quem agiu que outra pessoa mudou a equipe.
  const [vez, setVez] = useState(0)
  const startup = nomeStartup(id, jornada)
  const comLista = usePrototipo((s) => s.listas[id].envios.length > 0)

  const dados: LeituraEquipe = {
    equipe: equipe && lerEquipe(id, startup, jornada, equipe),
    documentos: (Object.keys(nomesDocumento) as TipoDocumento[])
      .filter((tipo) => jornada.documentos[tipo].situacao !== "nao-iniciado")
      .map((tipo) => ({ id: tipo, nome: startup, tipo })),
    temPerfil: Boolean(jornada.perfil),
    startup,
  }

  const trocar = (mudar: (id: StartupId) => void) => async () => {
    setVez((atual) => atual + 1)
    mudar(id)
  }
  const acoes: AcoesEquipe = {
    ...acoesConvite,
    criar: trocar(criarEquipe),
    encerrar: async () => mudarColega(id, null),
    representar: async () => mudarColega(id, "representante"),
    sair: trocar(deixarEquipe),
    desfazer: trocar(deixarEquipe),
  }
  return <TelaEquipe key={vez} dados={dados} acoes={acoes} comEnvios={Object.values(jornada.documentos).some(({ enviadoEm }) => enviadoEm)} comLista={comLista} />
}
