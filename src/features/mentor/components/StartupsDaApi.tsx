"use client"

import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerStartups } from "@/features/mentor/cliente-mentor"
import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { SessaoExpiradaError } from "@/lib/api"

export function StartupsDaApi() {
  // O CriarCE cria e encerra vínculos: relida ao abrir a tela e ao voltar para a aba.
  const leitura = useLeitura(["startups-do-mentor"], lerStartups, repetirConsulta, { staleTime: 0, refetchOnWindowFocus: true })
  // Uma falha na releitura mantém a tela. Sem sessão ou sem acesso (`null`), os nomes não podem continuar nela.
  if (!leitura.data || leitura.error instanceof SessaoExpiradaError)
    return <EsperaDaLeitura leitura={leitura} variante="mentor" falha="Não foi possível carregar as suas startups." />
  return <TelaStartupsMentor startups={leitura.data} />
}
