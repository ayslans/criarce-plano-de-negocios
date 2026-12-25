"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import * as api from "@/features/administracao/cliente-administracao"
import { TelaAdministracao } from "@/features/administracao/components/TelaAdministracao"
import { comAcionada, type AcoesAdministracao, type DadosAdministracao } from "@/features/administracao/tipos"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { comConvite, NAO_SAIU, type Convite } from "@/features/convite/enviados"
import { RecusaError } from "@/lib/api"

const queryKey = ["administracao"]

export function AdministracaoDaApi() {
  const queryClient = useQueryClient()
  const leitura = useLeitura(queryKey, api.lerAdministracao)
  const fila = useRef<Promise<unknown>>(Promise.resolve())

  // Uma por vez, na ordem: a releitura de uma ação, mais lenta, não traz de volta o que a seguinte já mudou.
  function naFila(tarefa: () => Promise<void>): Promise<void> {
    const vez = fila.current.then(tarefa)
    fila.current = vez.catch(() => undefined)
    return vez
  }

  const atualizar = (mudar: () => Promise<(lido: DadosAdministracao) => DadosAdministracao>) =>
    naFila(async () => {
      // Uma leitura pedida antes da gravação traria o dado antigo de volta.
      await queryClient.cancelQueries({ queryKey })
      const novo = await mudar()
      queryClient.setQueryData<DadosAdministracao>(queryKey, (lido) => lido && novo(lido))
    })

  const guardar = (convite: Convite) => atualizar(async () => (lido) => ({ ...lido, convites: comConvite(lido.convites, convite) }))

  /** `equipeId`: a startup em que a pessoa agiu, que continua na tela se a equipe foi desfeita. */
  const reler = (equipeId?: string) =>
    atualizar(async () => {
      const novos = await api.lerAdministracao()
      return (lido) => ({ ...novos, startups: comAcionada(lido.startups, novos.startups, equipeId) })
    })

  // A API grava o convite mesmo quando o e-mail não sai: a lista mostra a linha, e quem enviou vê a falha.
  async function enviar(pedido: Promise<Convite>) {
    const convite = await pedido
    await guardar(convite)
    if (convite.situacao === "nao-enviado") throw new RecusaError(NAO_SAIU)
  }

  // Numa recusa, algo mudou depois da leitura, como quando a pessoa já aceitou o convite: tudo é relido.
  // A recusa espera a releitura: antes dela, o foco voltaria a um botão que está para sair da tela.
  async function relerSeRecusar<T>(pedido: Promise<T>, equipeId?: string) {
    try {
      return await pedido
    } catch (erro) {
      if (erro instanceof RecusaError) await reler(equipeId).catch(() => undefined)
      throw erro
    }
  }

  // Um vínculo aparece em mais de uma lista: a ação só termina com todas relidas. Se a releitura falhar, o que está na tela
  // já não vale: a leitura recomeça do zero, com a espera e a falha de sempre no lugar da tela.
  async function agir(pedido: Promise<unknown>, equipeId?: string) {
    await relerSeRecusar(pedido, equipeId)
    await reler(equipeId).catch(() => naFila(() => queryClient.resetQueries({ queryKey })))
  }

  if (!leitura.data) return <EsperaDaLeitura leitura={leitura} variante="criarce" falha="Não foi possível carregar a administração." />
  const { startups } = leitura.data

  const acoes: AcoesAdministracao = {
    convidar: (email) => enviar(api.convidar(email)),
    reenviar: (id) => enviar(relerSeRecusar(api.reenviar(id))),
    cancelar: (id) => relerSeRecusar(api.cancelar(id)).then(guardar),
    vincular: (mentorId, equipeId) => agir(api.vincular(mentorId, equipeId), equipeId),
    encerrarVinculo: (id) => agir(api.encerrarVinculo(id), startups.find(({ vinculoId }) => vinculoId === id)?.id),
    encerrarAcesso: (id) => agir(api.encerrarAcesso(id)),
  }
  return <TelaAdministracao dados={leitura.data} acoes={acoes} />
}
