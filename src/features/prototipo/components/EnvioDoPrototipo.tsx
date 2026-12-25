"use client"

import { useQueryClient } from "@tanstack/react-query"
import { TelaEnvio } from "@/features/documentos/components/TelaEnvio"
import { lerPlanoLocal } from "@/features/plano/cliente-planos"
import { salvarPendentes } from "@/features/plano/hooks"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { oQueFalta } from "@/features/prototipo/secoes-documentos"
import { enviar } from "@/features/prototipo/store"
import { nomesDocumento, planoDaStartup, type TipoDocumento } from "@/features/prototipo/tipos"
import { RecusaError } from "@/lib/api"
import { armazenamentoLocal } from "@/lib/armazenamento"
import { usePlanStore } from "@/stores/usePlanStore"

export function EnvioDoPrototipo({ tipo }: { tipo: TipoDocumento }) {
  const { id, jornada } = useStartupAtual()
  const queryClient = useQueryClient()
  const planoId = planoDaStartup[id]
  // O plano aberto nesta aba é o mais novo; sem ele, vale o que está gravado.
  const aberto = usePlanStore((s) => (s.plano?.id === planoId ? s.plano : null))
  const nome = jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome
  const documento = {
    id: tipo,
    nome: nomesDocumento[tipo],
    href: tipo === "plano" ? `/planos/${planoId}/capa` : `/documentos/${tipo}`,
    faltas: oQueFalta(tipo, jornada, tipo === "plano" ? (aberto ?? lerPlanoLocal(armazenamentoLocal(), planoId)) : null),
  }

  async function confirmar() {
    try {
      // A edição pendente é gravada antes de o documento travar.
      await salvarPendentes(queryClient)
    } catch {
      throw new RecusaError("Não foi possível salvar as últimas alterações, por isso o documento não foi enviado. Volte ao documento, confira os campos e tente de novo.")
    }
    enviar(id, tipo)
  }

  return (
    <TelaEnvio
      tipo={tipo}
      nome={nome}
      mentor={USUARIOS.find((u) => u.papel === "mentor")!.nome}
      representante={nome}
      situacao={jornada.documentos[tipo].situacao}
      impedimento={null}
      planos={[documento]}
      avisoPorEmail={false}
      unico={false}
      enviar={confirmar}
    />
  )
}
