"use client"

import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { lerStartups } from "@/features/mentor/cliente-mentor"
import { TelaStartupsMentor } from "@/features/mentor/components/TelaStartupsMentor"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"

export function StartupsDaApi() {
  // O CriarCE cria e encerra vínculos: relida ao abrir a tela e ao voltar para a aba.
  const leitura = useLeitura(["startups-do-mentor"], lerStartups, repetirConsulta, { staleTime: 0, refetchOnWindowFocus: true })
  // Uma falha na releitura mantém a tela. Sem sessão ou sem acesso, os nomes não podem continuar nela.
  const semAcesso = leitura.error instanceof SessaoExpiradaError || leitura.error instanceof RecusaError

  if (!leitura.data || semAcesso) return <EsperaDaLeitura leitura={leitura} variante="mentor" falha="Não foi possível carregar as suas startups." />
  return <TelaStartupsMentor startups={leitura.data} />
}
