"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useMemo } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { useEnvioAoSair } from "@/components/shared/useEnvioAoSair"
import { VERSAO_CONSENTIMENTO } from "@/features/assistente/blocos"
import { consentir, retirarConsentimento } from "@/features/assistente/cliente"
import { CHAVE_ASSISTENTE, useAssistente } from "@/features/assistente/components/DialogoAssistente"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { listaDaApi } from "@/features/lista/cliente-lista"
import { TelaMontarLista, VoltarAStartups } from "@/features/lista/components/TelaMontarLista"
import { salvarLista } from "@/features/lista/salvar-lista"
import { CHAVE_STARTUPS } from "@/features/mentor/startups"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"
import { SessaoExpiradaError } from "@/lib/api"
import { esquecerLista, listaEmEdicao, porSalvar, receberLista, useListasStore } from "@/stores/useListasStore"

export const SemAcesso = () => (
  <>
    <BarraJornada variante="mentor" />
    <main className={CORPO_TELA}>
      <p role="alert">Sua conta não tem acesso a esta startup.</p>
      <div>
        <VoltarAStartups />
      </div>
    </main>
  </>
)

export function MontarListaDaApi({ startup }: { startup: string }) {
  const queryClient = useQueryClient()
  const servico = useMemo(() => listaDaApi(startup), [startup])
  const leitura = useLeitura(["lista-do-mentor", startup], servico.ler, repetirConsulta, { staleTime: 0, gcTime: 0, refetchOnWindowFocus: true })
  const assistente = useAssistente()
  const lista = useListasStore((s) => s.listas[startup])
  const { data, dataUpdatedAt, error, refetch } = leitura

  // Pela hora, e não só pelo dado: uma leitura ignorada pode se repetir igual quando já não há nada por salvar.
  useEffect(() => {
    if (data) receberLista(startup, servico, data)
    // Sem o vínculo, nada mais pode ser gravado aqui.
    if (data === null) esquecerLista(startup)
  }, [data, dataUpdatedAt, startup, servico])

  useEnvioAoSair(useCallback((keepalive) => salvarLista(startup, keepalive), [startup]))
  // Na volta, a tela espera pela leitura. O que não foi salvo continua guardado.
  useEffect(
    () => () => {
      const atual = listaEmEdicao(startup)
      if (atual && !porSalvar(atual)) esquecerLista(startup)
    },
    [startup],
  )

  const sessaoExpirada = error instanceof SessaoExpiradaError
  const pendencia = useSessaoExpirada(sessaoExpirada)
  if (data === null) return <SemAcesso />
  if (!lista || (sessaoExpirada && !pendencia)) return <EsperaDaLeitura leitura={leitura} variante="mentor" falha="Não foi possível carregar a lista." />

  const guardar = (estado: Awaited<ReturnType<typeof consentir>>) => queryClient.setQueryData(CHAVE_ASSISTENTE, estado)
  return (
    <TelaMontarLista
      startup={startup}
      lista={sessaoExpirada ? { ...lista, sessaoExpirada } : lista}
      pesquisa={
        assistente && {
          autorizada: assistente.consentido,
          autorizar: async () => guardar(await consentir(VERSAO_CONSENTIMENTO)),
          retirar: async () => guardar(await retirarConsentimento()),
        }
      }
      aoRecusar={() => {
        void refetch()
        void queryClient.invalidateQueries({ queryKey: CHAVE_ASSISTENTE })
      }}
      // A lista de startups guardada mostraria o envio anterior.
      aoEnviar={() => queryClient.removeQueries({ queryKey: CHAVE_STARTUPS })}
    />
  )
}
