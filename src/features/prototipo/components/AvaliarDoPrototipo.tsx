"use client"

import { PlanoEnviado } from "@/features/mentor/components/PlanoEnviado"
import { TelaAvaliar } from "@/features/mentor/components/TelaAvaliar"
import { lerPlanoLocal } from "@/features/plano/cliente-planos"
import { TextoEnviado } from "@/features/documentos/components/TextoEnviado"
import { nomeStartup } from "@/features/prototipo/startups"
import { registrarParecer, usePrototipo } from "@/features/prototipo/store"
import { planoDaStartup, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"
import { armazenamentoLocal } from "@/lib/armazenamento"

function Conteudo({ startup, tipo }: { startup: StartupId; tipo: TipoDocumento }) {
  const respostas = usePrototipo((s) => s.startups[startup].documentos[tipo].respostas)
  if (tipo === "plano") {
    const plano = lerPlanoLocal(armazenamentoLocal(), planoDaStartup[startup])
    return plano && <PlanoEnviado plano={plano} />
  }
  return <TextoEnviado tipo={tipo} secoes={respostas} />
}

export function AvaliarDoPrototipo({ startup, tipo }: { startup: StartupId; tipo: TipoDocumento }) {
  const jornada = usePrototipo((s) => s.startups[startup])
  const { situacao, pareceres } = jornada.documentos[tipo]
  return (
    <TelaAvaliar
      startup={startup}
      tipo={tipo}
      documento={{ startup: nomeStartup(startup, jornada), situacao, pareceres: pareceres.toReversed() }}
      registrar={async (avaliado) => registrarParecer(startup, tipo, avaliado)}
    >
      <Conteudo startup={startup} tipo={tipo} />
    </TelaAvaliar>
  )
}
