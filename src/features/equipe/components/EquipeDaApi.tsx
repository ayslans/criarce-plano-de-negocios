"use client"

import { useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { comConvite, NAO_SAIU, type Convite } from "@/features/convite/enviados"
import * as api from "@/features/equipe/cliente-equipe"
import { TelaEquipe } from "@/features/equipe/components/TelaEquipe"
import { FORA_DA_EQUIPE, type AcoesEquipe, type Equipe, type LeituraEquipe } from "@/features/equipe/tipos"
import { repetirConsulta, trocarDePagina } from "@/features/plano/cliente-planos"
import { salvarAntesDeTrocar } from "@/features/plano/hooks"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const queryKey = ["equipe"]
const SEM_RESPOSTA = "Não foi possível confirmar. Confira a conexão e tente novamente."

// Sem resposta, o pedido pode ter dado certo. Todos podem ser repetidos.
const paraTela = (erro: unknown) => (erro instanceof RecusaError || erro instanceof SessaoExpiradaError ? erro : new RecusaError(SEM_RESPOSTA))

/** A conta usada mudou sem recarregar a página: o que foi lido na anterior sai da memória, menos o texto por salvar. */
function esquecerDocumentos(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: ({ queryKey: [area] }) => area !== "equipe" && area !== "conta" })
  const { dirty, abandonar } = usePlanStore.getState()
  if (dirty.size === 0) abandonar()
}

export function EquipeDaApi() {
  const queryClient = useQueryClient()
  // Colegas mudam a equipe, e a lista de documentos precisa ser a atual: relida ao abrir a tela e ao voltar para a aba.
  const leitura = useLeitura(queryKey, api.lerEquipe, repetirConsulta, { staleTime: 0, refetchOnWindowFocus: true })
  const naTela = leitura.data && (leitura.data.equipe?.id ?? null)
  const anterior = useRef(naTela)

  useEffect(() => {
    if (anterior.current !== undefined && naTela !== anterior.current) esquecerDocumentos(queryClient)
    anterior.current = naTela
  }, [naTela, queryClient])

  if (!leitura.data) return <EsperaDaLeitura leitura={leitura} variante="startup" falha="Não foi possível carregar a sua equipe." />

  async function reler() {
    // Uma releitura pedida antes da ação traria o dado antigo de volta.
    await queryClient.cancelQueries({ queryKey })
    return queryClient.fetchQuery({ queryKey, queryFn: api.lerEquipe, staleTime: 0, networkMode: "always" })
  }

  async function guardar(mudar: (equipe: Equipe) => Equipe) {
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<LeituraEquipe>(queryKey, (lida) => (lida?.equipe ? { ...lida, equipe: mudar(lida.equipe) } : lida))
  }

  /** Depois de qualquer falha, a equipe é relida. A falha espera por isso: antes, o foco voltaria a um botão que está para sair da tela. */
  async function agir<T>(pedido: () => Promise<T>): Promise<T> {
    try {
      return await pedido()
    } catch (erro) {
      await reler().catch(() => undefined)
      throw paraTela(erro)
    }
  }

  const guardarConvite = (convite: Convite) => guardar((equipe) => ({ ...equipe, convites: equipe.convites && comConvite(equipe.convites, convite) }))

  // A API grava o convite mesmo quando o e-mail não sai: a lista mostra a linha, e quem enviou vê a falha.
  async function enviar(pedido: () => Promise<Convite>) {
    const convite = await agir(pedido)
    await guardarConvite(convite)
    if (convite.situacao === "nao-enviado") throw new RecusaError(NAO_SAIU)
  }

  // O pedido de convite não leva a equipe: de uma aba antiga, iria para a equipe em que a pessoa está agora.
  async function convidarParaEsta(email: string) {
    const { equipe } = await reler()
    if (equipe?.id !== naTela) throw new RecusaError(FORA_DA_EQUIPE)
    return api.convidar(email)
  }

  /** Criar, sair e desfazer mudam a conta em que os documentos ficam. */
  async function trocarDeConta(pedido: () => Promise<unknown>): Promise<void> {
    await salvarAntesDeTrocar(queryClient)
    try {
      await pedido()
    } catch (erro) {
      const lida = await reler().catch(() => undefined)
      // Sem resposta, a releitura diz se a troca aconteceu.
      if (!lida || (lida.equipe?.id ?? null) === naTela) throw paraTela(erro)
    }
    await trocarDePagina("/equipe")
  }

  const acoes: AcoesEquipe = {
    criar: () => trocarDeConta(api.criar),
    convidar: (email) => enviar(() => convidarParaEsta(email)),
    reenviar: (id) => enviar(() => api.reenviar(id)),
    cancelar: (id) => agir(() => api.cancelar(id)).then(guardarConvite),
    encerrar: (id) => agir(() => api.encerrar(id)).then((equipe) => guardar(() => equipe)),
    representar: (id) => agir(() => api.representar(id)).then((equipe) => guardar(() => equipe)),
    sair: () => trocarDeConta(() => api.sair(naTela!)),
    desfazer: () => trocarDeConta(() => api.desfazer(naTela!)),
  }
  return <TelaEquipe dados={leitura.data} acoes={acoes} />
}
