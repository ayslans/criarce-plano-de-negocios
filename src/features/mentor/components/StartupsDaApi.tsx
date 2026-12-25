"use client"

import { EsperaDaLeitura } from "@/features/conta/leitura"
import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { useStartups } from "@/features/mentor/startups"
import { SessaoExpiradaError } from "@/lib/api"

export function StartupsDaApi() {
  const leitura = useStartups()
  // Uma falha na releitura mantém a tela. Sem sessão ou sem acesso (`null`), os nomes não podem continuar nela.
  if (!leitura.data || leitura.error instanceof SessaoExpiradaError)
    return <EsperaDaLeitura leitura={leitura} variante="mentor" falha="Não foi possível carregar as suas startups." />
  return <TelaStartupsMentor startups={leitura.data} />
}
