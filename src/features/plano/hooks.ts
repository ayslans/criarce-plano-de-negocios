"use client"

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { clientePlanos, GravacaoSuperadaError, repetirConsulta } from "@/features/plano/cliente-planos"
import { calcularProgresso } from "@/features/plano/progresso"
import type { ChaveSalvavel } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"
import type { BusinessPlan } from "@/types/business-plan"

export const ATRASO_AUTOSAVE_MS = 800

export function usePlano(id: string) {
  const consulta = useQuery({ queryKey: ["plan", id], queryFn: () => clientePlanos.obter(id), retry: repetirConsulta })
  const hidratar = usePlanStore((s) => s.hidratar)
  const { data } = consulta

  // Só hidrata ao trocar de plano: um refetch não pode sobrescrever edições locais.
  useEffect(() => {
    if (data && usePlanStore.getState().plano?.id !== data.id) hidratar(data)
  }, [data, hidratar])

  return consulta
}

const enviarSecao = (id: string, secao: ChaveSalvavel, dados: unknown, keepalive = false) =>
  clientePlanos.salvarSecao(id, secao, dados, keepalive)

// A resposta repetida de um reenvio traz a versão daquela gravação: não pode apagar o que foi salvo depois.
// Sem entrada no cache não há como comparar, e a próxima abertura consulta o servidor.
const guardarResposta = (queryClient: QueryClient, id: string, salvo: BusinessPlan) =>
  queryClient.setQueryData<BusinessPlan>(["plan", id], (atual) => (atual && salvo.atualizadoEm < atual.atualizadoEm ? atual : atual && salvo))

export class RascunhoInvalidoError extends Error {}

/** Grava o que ainda está sujo e só resolve com tudo confirmado. Para antes de encerrar a sessão. */
export async function salvarPendentes(queryClient: QueryClient): Promise<void> {
  // Valor fora do schema nunca chegou à store: sair agora o perderia.
  if (usePlanStore.getState().rascunhoInvalido) throw new RascunhoInvalidoError("Há um valor inválido na tela")
  // Repete enquanto houver edição feita durante o envio.
  while (usePlanStore.getState().dirty.size > 0) {
    const { plano, dirty, marcarSalvo, marcarErro } = usePlanStore.getState()
    if (!plano) return
    await Promise.all(
      [...dirty].map(async (secao) => {
        const enviado = plano[secao]
        try {
          guardarResposta(queryClient, plano.id, await enviarSecao(plano.id, secao, enviado))
        } catch (erro) {
          // A seção segue dirty, e a próxima volta confirma a versão nova.
          if (erro instanceof GravacaoSuperadaError) return
          throw erro
        }
        if (usePlanStore.getState().plano?.[secao] === enviado) marcarSalvo(secao, new Date())
      }),
    ).catch((erro) => {
      marcarErro()
      throw erro
    })
  }
}

/**
 * O formulário só grava na store quando o campo perde o foco, e recarregar a página não tira o foco dele.
 * O evento percorre o mesmo caminho da saída normal do campo, inclusive a conversão dos numéricos, sem mover o cursor.
 */
const gravarCampoEmFoco = () => {
  const campo = document.activeElement
  if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement) campo.dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
}

export function useAutosave(id: string) {
  const queryClient = useQueryClient()
  const { mutateAsync } = useMutation({
    mutationFn: ({ secao, dados }: { secao: ChaveSalvavel; dados: unknown }) => enviarSecao(id, secao, dados),
  })

  useEffect(() => {
    const timers = new Map<ChaveSalvavel, ReturnType<typeof setTimeout>>()
    const emVoo = new Set<ChaveSalvavel>()
    const guardarNoCache = (salvo: BusinessPlan) => guardarResposta(queryClient, id, salvo)

    const agendar = (secao: ChaveSalvavel) => {
      clearTimeout(timers.get(secao))
      timers.set(secao, setTimeout(() => void enviar(secao), ATRASO_AUTOSAVE_MS))
    }

    const enviar = async (secao: ChaveSalvavel) => {
      timers.delete(secao)
      const { plano, dirty, marcarSalvando, marcarSalvo, marcarErro } = usePlanStore.getState()
      if (plano?.id !== id || !dirty.has(secao) || emVoo.has(secao)) return
      const enviado = plano[secao]
      emVoo.add(secao)
      marcarSalvando()
      try {
        guardarNoCache(await mutateAsync({ secao, dados: enviado }))
        // Edição durante o envio: a seção segue dirty e é reenviada com o valor novo.
        if (usePlanStore.getState().plano?.[secao] === enviado) marcarSalvo(secao, new Date())
        else agendar(secao)
      } catch (erro) {
        // Superada: se a versão nova também falhar, a seção segue dirty e é reenviada.
        if (erro instanceof GravacaoSuperadaError) agendar(secao)
        else marcarErro()
      } finally {
        emVoo.delete(secao)
      }
    }

    /** Envia já todas as seções sujas. keepalive só ao fechar ou ocultar a aba: corpos acima de 64 KB são recusados com ele. */
    const descarregar = (keepalive: boolean) => {
      const { plano, dirty, marcarSalvo } = usePlanStore.getState()
      if (plano?.id !== id) return
      dirty.forEach((secao) => {
        const enviado = plano[secao]
        enviarSecao(id, secao, enviado, keepalive)
          .then((salvo) => {
            guardarNoCache(salvo)
            if (usePlanStore.getState().plano?.[secao] === enviado) marcarSalvo(secao, new Date())
          })
          .catch(() => undefined)
      })
    }

    // O campo em foco é gravado aqui, e não em um ouvinte do formulário: os filhos montam depois, e o deles rodaria após o envio.
    // Os timers seguem ativos: se a página continuar aberta e o envio falhar, o autosave tenta de novo.
    const antesDeFechar = (evento: BeforeUnloadEvent) => {
      gravarCampoEmFoco()
      const { plano, dirty, rascunhoInvalido } = usePlanStore.getState()
      if (plano?.id !== id || (dirty.size === 0 && !rascunhoInvalido)) return
      descarregar(true)
      evento.preventDefault()
    }
    // No celular, a aba oculta pode ser encerrada sem beforeunload.
    const aoOcultar = () => {
      if (document.visibilityState !== "hidden") return
      gravarCampoEmFoco()
      descarregar(true)
    }
    window.addEventListener("beforeunload", antesDeFechar)
    document.addEventListener("visibilitychange", aoOcultar)

    const cancelar = usePlanStore.subscribe((estado, anterior) => {
      if (estado.plano?.id !== id) return
      estado.dirty.forEach((secao) => {
        if (estado.plano?.[secao] !== anterior.plano?.[secao]) agendar(secao)
      })
    })

    // Reabrindo o plano: o que ficou sem salvar (sessão expirada, falha de rede) é reenviado sem esperar nova edição.
    const aberto = usePlanStore.getState()
    if (aberto.plano?.id === id) aberto.dirty.forEach(agendar)

    return () => {
      cancelar()
      timers.forEach(clearTimeout)
      window.removeEventListener("beforeunload", antesDeFechar)
      document.removeEventListener("visibilitychange", aoOcultar)
      const { plano, dirty } = usePlanStore.getState()
      // Cache local coerente com a store, caso a volta ao plano ocorra antes da resposta do servidor.
      // A store guarda a data da abertura: a do cache, mais nova, fica para barrar respostas repetidas.
      if (plano?.id === id && dirty.size > 0)
        queryClient.setQueryData<BusinessPlan>(["plan", id], (atual) =>
          atual && atual.atualizadoEm > plano.atualizadoEm ? { ...plano, atualizadoEm: atual.atualizadoEm } : plano,
        )
      descarregar(false)
    }
  }, [id, mutateAsync, queryClient])
}

export function useProgresso(): Record<number, number> {
  const plano = usePlanStore((s) => s.plano)
  return useMemo(() => (plano ? calcularProgresso(plano) : {}), [plano])
}
