"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRef } from "react"
import * as api from "@/features/administracao/cliente-administracao"
import { TelaAdministracao } from "@/features/administracao/components/TelaAdministracao"
import { comAcionada, type AcoesAdministracao, type DadosAdministracao } from "@/features/administracao/tipos"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { comConvite, NAO_SAIU, type Convite } from "@/features/convite/enviados"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { RecusaError } from "@/lib/api"

const queryKey = ["administracao"]

export function AdministracaoDaApi() {
  const queryClient = useQueryClient()
  const leitura = useLeitura(queryKey, api.lerAdministracao)
  const fila = useRef<Promise<unknown>>(Promise.resolve())

  // Uma por vez, na ordem: a releitura de uma ação, mais lenta, não traz de volta o que a seguinte já mudou.
  function atualizar(mudar: () => unknown): Promise<void> {
    const vez = fila.current.then(async () => {
      // Uma leitura pedida antes da gravação traria o dado antigo de volta.
      await queryClient.cancelQueries({ queryKey })
      await mudar()
    })
    fila.current = vez.catch(() => undefined)
    return vez
  }

  const guardar = (convite: Convite) =>
    atualizar(() => queryClient.setQueryData<DadosAdministracao>(queryKey, (lido) => lido && { ...lido, convites: comConvite(lido.convites, convite) }))

  /** `equipeId`: a startup em que a pessoa agiu, que continua na tela se a equipe foi desfeita. */
  async function lerDepoisDeAgir(equipeId?: string) {
    const novos = await api.lerAdministracao()
    const antes = queryClient.getQueryData<DadosAdministracao>(queryKey)?.startups ?? []
    return { ...novos, startups: comAcionada(antes, novos.startups, equipeId) }
  }

  /** Enquanto lê e repete, a tela continua como está, com o que foi digitado e escolhido. */
  const reler = (equipeId?: string, retry: typeof repetirConsulta | false = false) =>
    atualizar(() => queryClient.fetchQuery({ queryKey, queryFn: () => lerDepoisDeAgir(equipeId), retry, staleTime: 0, networkMode: "always" }))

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

  // Um vínculo aparece em mais de uma lista: a ação só termina com todas relidas. Se a última tentativa falhar, o que foi
  // lido já não vale: sem ele, a falha da leitura toma o lugar da tela, e quem voltar depois lê de novo.
  async function agir(pedido: Promise<unknown>, equipeId?: string) {
    await relerSeRecusar(pedido, equipeId)
    await reler(equipeId, repetirConsulta).catch(() => queryClient.getQueryCache().find({ queryKey })?.setState({ data: undefined }))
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
    concluirFase: (startupId, fase) => agir(api.concluirFase(startupId, fase), startupId),
    desfazerFase: (startupId, fase) => agir(api.desfazerFase(startupId, fase), startupId),
  }
  return <TelaAdministracao dados={leitura.data} acoes={acoes} />
}
