"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { calcularProgresso } from "@/features/plano/progresso"
import type { SecaoPlano } from "@/lib/etapas"
import { usePlanStore } from "@/stores/usePlanStore"
import type { BusinessPlan } from "@/types/business-plan"

export const ATRASO_AUTOSAVE_MS = 800

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(url, init)
  if (!resposta.ok) throw new Error(`Falha ${resposta.status} em ${url}`)
  return resposta.json() as Promise<T>
}

export function usePlano(id: string) {
  const consulta = useQuery({ queryKey: ["plan", id], queryFn: () => pedir<BusinessPlan>(`/api/plans/${id}`) })
  const hidratar = usePlanStore((s) => s.hidratar)
  const { data } = consulta

  // Só hidrata ao trocar de plano: um refetch não pode sobrescrever edições locais.
  useEffect(() => {
    if (data && usePlanStore.getState().plano?.id !== data.id) hidratar(data)
  }, [data, hidratar])

  return consulta
}

export function useAutosave(id: string) {
  const { mutateAsync } = useMutation({
    mutationFn: ({ secao, dados }: { secao: SecaoPlano; dados: unknown }) =>
      pedir<BusinessPlan>(`/api/plans/${id}/sections/${secao}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(dados),
      }),
  })

  useEffect(() => {
    const timers = new Map<SecaoPlano, ReturnType<typeof setTimeout>>()
    const emVoo = new Set<SecaoPlano>()

    const agendar = (secao: SecaoPlano) => {
      clearTimeout(timers.get(secao))
      timers.set(secao, setTimeout(() => void enviar(secao), ATRASO_AUTOSAVE_MS))
    }

    const enviar = async (secao: SecaoPlano) => {
      timers.delete(secao)
      const { plano, dirty, marcarSalvando, marcarSalvo, marcarErro } = usePlanStore.getState()
      if (!plano || !dirty.has(secao) || emVoo.has(secao)) return
      const enviado = plano[secao]
      emVoo.add(secao)
      marcarSalvando()
      try {
        await mutateAsync({ secao, dados: enviado })
        // Edição durante o envio: a seção segue dirty e é reenviada com o valor novo.
        if (usePlanStore.getState().plano?.[secao] === enviado) marcarSalvo(secao, new Date())
        else agendar(secao)
      } catch {
        marcarErro()
      } finally {
        emVoo.delete(secao)
      }
    }

    const cancelar = usePlanStore.subscribe((estado, anterior) => {
      if (estado.plano?.id !== id) return
      estado.dirty.forEach((secao) => {
        if (estado.plano?.[secao] !== anterior.plano?.[secao]) agendar(secao)
      })
    })

    return () => {
      cancelar()
      timers.forEach(clearTimeout)
    }
  }, [id, mutateAsync])
}

export function useProgresso(): Record<number, number> {
  const plano = usePlanStore((s) => s.plano)
  return useMemo(() => (plano ? calcularProgresso(plano) : {}), [plano])
}
