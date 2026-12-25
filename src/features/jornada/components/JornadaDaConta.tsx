"use client"

import { notifyManager, useQueryClient } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { gravarJornada, lerJornada } from "@/features/jornada/cliente-jornada"
import { ContextoJornada } from "@/features/jornada/contexto"
import type { LeituraJornada, MudancaJornada } from "@/features/jornada/tipos"

const queryKey = ["jornada"]
const abrirFase = () => ({ href: "/planos" })

/** Lê a jornada da conta na API. As telas só aparecem com a leitura feita: falha nunca vira "sem perfil". */
export function JornadaDaConta({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const leitura = useLeitura(queryKey, lerJornada)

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
  if (leitura.data) return <ContextoJornada value={{ ...leitura.data, salvar, abrirFase }}>{children}</ContextoJornada>
  return <EsperaDaLeitura leitura={leitura} variante="startup" carregando="Carregando sua jornada" falha="Não foi possível carregar sua jornada." />
}
