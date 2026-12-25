"use client"

import { EsperaDaLeitura } from "@/features/conta/leitura"
import { TelaAvaliacoes } from "@/features/mentor/components/TelaAvaliacoes"
import { useStartups } from "@/features/mentor/startups"
import { SessaoExpiradaError } from "@/lib/api"

export function AvaliacoesDaApi() {
  const leitura = useStartups()
  if (!leitura.data || leitura.error instanceof SessaoExpiradaError)
    return <EsperaDaLeitura leitura={leitura} variante="mentor" falha="Não foi possível carregar as suas avaliações." />
  return <TelaAvaliacoes startups={leitura.data} />
}
