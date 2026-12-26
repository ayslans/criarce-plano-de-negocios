"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerRecebidas } from "@/features/lista/cliente-lista"
import { TelaListaCompras } from "@/features/lista/components/TelaListaCompras"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { SessaoExpiradaError } from "@/lib/api"

/** Relida ao voltar para a aba: o mentor pode ter enviado outra. */
export function ListaDaApi() {
  const router = useRouter()
  const leitura = useLeitura(["lista-recebida"], lerRecebidas, repetirConsulta, { staleTime: 0, refetchOnWindowFocus: true })
  const [ultimo, ...anteriores] = leitura.data ?? []
  const semEnvio = leitura.data !== undefined && !ultimo

  useEffect(() => {
    if (semEnvio) router.replace("/planos")
  }, [semEnvio, router])

  if (semEnvio) return null
  if (!ultimo || leitura.error instanceof SessaoExpiradaError) return <EsperaDaLeitura leitura={leitura} variante="startup" carregando="Carregando lista" falha="Não foi possível carregar a sua lista." />
  return <TelaListaCompras envios={[ultimo, ...anteriores]} />
}
