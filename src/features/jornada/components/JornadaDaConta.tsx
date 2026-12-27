"use client"

import { notifyManager, useQueryClient } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { useAvanco } from "@/features/jornada/avanco"
import { gravarJornada, lerJornada } from "@/features/jornada/cliente-jornada"
import { ContextoJornada } from "@/features/jornada/contexto"
import type { LeituraJornada, MudancaJornada } from "@/features/jornada/tipos"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"
import { SessaoExpiradaError } from "@/lib/api"

const queryKey = ["jornada"]
const abrirFase = () => ({ href: "/planos" })

/** Lê a jornada da conta na API. As telas só aparecem com a leitura feita: falha nunca vira "sem perfil". */
export function JornadaDaConta({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const leitura = useLeitura(queryKey, lerJornada)
  // Sem trilha, o mapa não abre.
  const avanco = useAvanco(Boolean(leitura.data?.jornada?.trilha))
  useSessaoExpirada(avanco.error instanceof SessaoExpiradaError)
  // A nova tentativa zera o erro: isFetchedAfterMount mantém o aviso enquanto ela dura.
  const falhaDoAvanco = !avanco.data && avanco.isFetchedAfterMount ? { tentando: avanco.isFetching, tentar: () => void avanco.refetch() } : undefined

  async function salvar(mudanca: MudancaJornada) {
    const jornada = await gravarJornada(mudanca)
    // Uma releitura pedida antes da gravação traria o dado antigo de volta.
    await queryClient.cancelQueries({ queryKey })
    const { startup, cidade } = jornada.perfil
    const equipe = { startup, cidade, trilha: jornada.trilha }
    queryClient.setQueryData<LeituraJornada>(queryKey, (lido) => lido && { ...lido, jornada, equipe: lido.equipe && equipe })
    // O Query agenda o aviso aos componentes: sem esperar por ele, a tela seguinte abriria sem o dado e redirecionaria.
    await new Promise<void>((resolver) => notifyManager.schedule(resolver))
  }

  // O dado decide, e não o erro: uma releitura que falha não tira a pessoa do formulário.
  if (leitura.data)
    return <ContextoJornada value={{ ...leitura.data, salvar, abrirFase, avanco: avanco.data ?? null, falhaDoAvanco }}>{children}</ContextoJornada>
  return <EsperaDaLeitura leitura={leitura} variante="startup" carregando="Carregando sua jornada" falha="Não foi possível carregar sua jornada." />
}
