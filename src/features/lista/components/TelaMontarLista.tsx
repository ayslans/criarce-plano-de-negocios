"use client"

import { useMutation } from "@tanstack/react-query"
import { useEffect, useId, useRef, useState } from "react"
import { ArrowLeft } from "@phosphor-icons/react"
import Link from "next/link"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { SaveStatus } from "@/components/shared/SaveStatus"
import { Button } from "@/components/ui/button"
import { AutorizacaoDaPesquisa } from "@/features/lista/components/AutorizacaoDaPesquisa"
import { HistoricoDaLista } from "@/features/lista/components/HistoricoDaLista"
import { idDoCampo, ItemDaLista } from "@/features/lista/components/ItemDaLista"
import { ItensPorCorrigirError, manterMinhaLista, salvarLista, verListaSalva } from "@/features/lista/salvar-lista"
import { MAX_ITENS } from "@/features/lista/schema"
import type { Item } from "@/features/lista/tipos"
import { usePesquisa } from "@/features/lista/usePesquisa"
import { novaChave } from "@/features/plano/cliente-planos"
import { EscolhaDeTexto } from "@/features/plano/components/AvisoConflito"
import { SemSessao } from "@/features/plano/components/SemSessao"
import { RecusaError } from "@/lib/api"
import { cn } from "@/lib/utils"
import {
  conferirItem,
  listaEmEdicao,
  mesmoTexto,
  mudarItens,
  receberLista,
  usarSalva,
  voltarAosMeus,
  type ItemEmEdicao,
  type ListaEmEdicao,
} from "@/stores/useListasStore"

export const VoltarAStartups = () => (
  <Link href="/mentor/startups" className={`${ESTILO_LINK} gap-2`}>
    <ArrowLeft size={16} aria-hidden />
    Startups
  </Link>
)

/** O que a startup passa a ver, dito antes do envio. */
function efeitoDoEnvio(itens: Item[]) {
  const total = itens.length
  const semPrecos = itens.filter(({ ofertas }) => ofertas.length === 0).length
  const passaAVer = `A equipe passa a ver ${total === 1 ? "o item" : `os ${total} itens`}${semPrecos < total ? " e as ofertas" : ""}.`
  const seguem = semPrecos > 0 && (semPrecos === 1 ? "Um item segue sem preços." : `${semPrecos} itens seguem sem preços.`)
  return [passaAVer, seguem, "Você pode atualizar a lista depois, e esta continua à vista da startup."].filter(Boolean).join(" ")
}

export type PesquisaDePrecos = {
  autorizada: boolean
  autorizar(): Promise<unknown>
  /** Ausente no protótipo, que não envia nada. */
  retirar?(): Promise<unknown>
}

type Props = {
  /** O id da startup. */
  startup: string
  lista: ListaEmEdicao
  /** Ausente quando o servidor não tem a pesquisa. */
  pesquisa?: PesquisaDePrecos
  exemplo?: boolean
  /** O servidor recusou um pedido: o vínculo ou a autorização podem ter mudado. */
  aoRecusar?(): void
  aoEnviar?(): void
}

const semAcao = () => {}

export function TelaMontarLista({ startup, lista, pesquisa, exemplo, aoRecusar = semAcao, aoEnviar = semAcao }: Props) {
  const { servico, salva, itens, estado, salvoEm, sessaoExpirada, conflito } = lista
  const busca = usePesquisa(startup, aoRecusar)
  const [conferir, setConferir] = useState(false)
  const [novo, setNovo] = useState<string>()
  const [autorizacao, setAutorizacao] = useState<{ origem: HTMLElement; item?: string }>()
  const [confirmacao, setConfirmacao] = useState<HTMLElement>()
  const [enviada, setEnviada] = useState(false)
  const [comHistorico, setComHistorico] = useState(false)
  const pedido = useRef<{ versao: number; chave: string }>(undefined)
  const adicionar = useRef<HTMLButtonElement>(null)
  const avisoDeEnvio = useRef<HTMLParagraphElement>(null)
  const idHistorico = useId()
  const vendoSalva = conflito?.meu !== undefined

  useEffect(() => {
    if (novo) document.getElementById(idDoCampo(novo))?.focus()
  }, [novo])

  // A falha fica na situação do salvamento. Uma recusa pode ser o fim do vínculo.
  const salvar = () =>
    void salvarLista(startup).catch((erro) => {
      if (erro instanceof RecusaError && !(erro instanceof ItensPorCorrigirError) && !listaEmEdicao(startup)?.conflito) aoRecusar()
    })

  const reler = async () => {
    const lida = await servico.ler()
    if (!lida) return aoRecusar()
    receberLista(startup, servico, lida)
    return lida
  }

  function mudar(id: string, mudanca: Partial<ItemEmEdicao>) {
    setEnviada(false)
    mudarItens(startup, (atuais) => atuais.map((item) => (item.id === id ? { ...item, ...mudanca } : item)))
  }

  function incluir() {
    const id = novaChave()
    setEnviada(false)
    mudarItens(startup, (atuais) => [...atuais, { id, item: "", quantidade: "1", especificacoes: "", referencia: "", retiradas: [] }])
    setNovo(id)
  }

  function remover(id: string) {
    setEnviada(false)
    mudarItens(startup, (atuais) => atuais.filter((item) => item.id !== id))
    salvar()
    // O botão sai com o item.
    adicionar.current?.focus()
  }

  const pesquisar = (origem: HTMLElement, item?: string) => (pesquisa?.autorizada ? void busca.pesquisar(item) : setAutorizacao({ origem, item }))

  function parar() {
    busca.parar()
    // O servidor pode ter concluído. Sem resposta, a próxima leitura traz os preços.
    void reler().catch(() => undefined)
  }

  /** A lista precisa estar salva, e na versão que o servidor tem agora. */
  const preparo = useMutation({
    networkMode: "always",
    mutationFn: async (origem: HTMLElement) => {
      setEnviada(false)
      await salvarLista(startup)
      const antes = listaEmEdicao(startup)
      const lida = await reler()
      if (!antes || !lida) return
      if (!mesmoTexto(antes.salva.itens, lida.itens)) throw new RecusaError("Esta lista mudou em outra janela. Confira os itens antes de enviar.")
      if (lida.itens.length === 0) throw new RecusaError("Inclua ao menos um item antes de enviar.")
      setConfirmacao(origem)
    },
    onError: (erro) => {
      if (!(erro instanceof ItensPorCorrigirError)) return
      setConferir(true)
      const item = listaEmEdicao(startup)?.itens.find((atual) => !conferirItem(atual).success)
      const campo = item && conferirItem(item).error?.issues[0].path[0]
      if (item) document.getElementById(idDoCampo(item.id, campo as "item"))?.focus()
    },
  })

  async function enviar() {
    const versao = listaEmEdicao(startup)!.salva.versao!
    // A mesma chave até haver uma recusa definitiva: o envio sem resposta pode ter sido registrado.
    const { chave } = (pedido.current = pedido.current?.versao === versao ? pedido.current : { versao, chave: novaChave() })
    try {
      receberLista(startup, servico, await servico.enviar(versao, chave))
    } catch (erro) {
      if (erro instanceof RecusaError) {
        pedido.current = undefined
        void reler().catch(() => undefined)
      }
      throw erro
    }
    setEnviada(true)
    aoEnviar()
  }

  const retirada = useMutation({ networkMode: "always", mutationFn: async () => (busca.parar(), pesquisa?.retirar?.()) })
  const cheia = itens.length >= MAX_ITENS
  const situacao = conflito ? "conflito" : estado

  return (
    <>
      <BarraJornada variante="mentor" atual="startups" />
      <main className={cn(CORPO_TELA, "max-w-[860px] grid-cols-[minmax(0,1fr)]")}>
        <div className="flex flex-col items-start gap-2">
          <VoltarAStartups />
          <p className="max-w-full text-sm wrap-anywhere text-texto-suave">{salva.startup}</p>
          <TituloTela>Lista de Compras</TituloTela>
          <p className="text-sm text-texto-suave">A startup vê a lista só depois do envio. Quanto mais específico o item, melhor a pesquisa de preços.</p>
        </div>
        {conflito && (
          <EscolhaDeTexto
            mudou="Esta lista mudou em outra janela."
            rotuloVer="Ver o texto salvo"
            vendoSalvo={vendoSalva}
            ver={() => verListaSalva(startup)}
            manter={() => manterMinhaLista(startup)}
            emAberto={() => Boolean(listaEmEdicao(startup)?.conflito)}
            usarSalvo={() => usarSalva(startup)}
            voltarAoMeu={() => voltarAosMeus(startup)}
            aoResolver={() => adicionar.current?.focus()}
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {sessaoExpirada ? <SemSessao /> : itens.length === 0 && !salvoEm ? <p className="text-sm text-texto-suave">A lista é salva quando você sai de cada campo.</p> : <SaveStatus estado={situacao} salvoEm={salvoEm} />}
          {pesquisa && !vendoSalva && (
            <Button variant="outline" className="min-h-11" onClick={(evento) => (busca.ativa ? parar() : pesquisar(evento.currentTarget))}>
              {busca.ativa ? "Parar" : "Pesquisar preços com IA"}
            </Button>
          )}
        </div>
        {!busca.falha?.item && <AvisoFalha erro={busca.falha?.erro ?? null} />}
        {itens.map((item, i) => (
          <ItemDaLista
            key={item.id}
            numero={i + 1}
            item={item}
            salvo={salva.itens.find(({ id }) => id === item.id)}
            soLeitura={vendoSalva}
            conferir={conferir}
            exemplo={exemplo}
            pesquisando={busca.atual === item.id}
            falha={busca.falha?.item === item.id ? busca.falha.erro : undefined}
            mudar={(mudanca) => mudar(item.id, mudanca)}
            salvar={salvar}
            remover={() => remover(item.id)}
            pesquisar={pesquisa && ((origem) => pesquisar(origem, item.id))}
            ocupada={busca.ativa}
          />
        ))}
        {itens.length === 0 && <p>A lista ainda não tem itens.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button ref={adicionar} variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={cheia || vendoSalva} focusableWhenDisabled onClick={incluir}>
              Adicionar item
            </Button>
            <Button variant="outline" className="min-h-11" aria-expanded={comHistorico} aria-controls={comHistorico ? idHistorico : undefined} onClick={() => setComHistorico(!comHistorico)}>
              {comHistorico ? "Ocultar histórico" : "Ver histórico"}
            </Button>
          </div>
          <Button
            className="min-h-11 aria-disabled:opacity-50"
            disabled={vendoSalva || busca.ativa || preparo.isPending}
            focusableWhenDisabled
            onClick={(evento) => preparo.mutate(evento.currentTarget)}
          >
            Enviar lista
          </Button>
        </div>
        {cheia && <p className="text-sm text-texto-suave">A lista tem até {MAX_ITENS} itens.</p>}
        <AvisoFalha erro={preparo.error} acao="preparar o envio" />
        {/* Sempre na página: recebe o foco depois do envio. */}
        <p ref={avisoDeEnvio} role="status" tabIndex={-1} className="outline-none empty:sr-only">
          {enviada && `Lista enviada à ${salva.startup}.`}
        </p>
        {comHistorico && <HistoricoDaLista id={idHistorico} startup={startup} servico={servico} versao={salva.versao} />}
        {pesquisa?.autorizada && pesquisa.retirar && (
          <div className="flex flex-col items-start gap-2">
            <Button variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={retirada.isPending} focusableWhenDisabled onClick={() => retirada.mutate()}>
              Retirar autorização
            </Button>
            <AvisoFalha erro={retirada.error} acao="retirar a autorização" />
          </div>
        )}
        {autorizacao && pesquisa && (
          <AutorizacaoDaPesquisa
            origem={autorizacao.origem}
            confirmar={async () => {
              await pesquisa.autorizar()
              void busca.pesquisar(autorizacao.item)
            }}
            aoFechar={() => setAutorizacao(undefined)}
          />
        )}
        {confirmacao && (
          <Confirmacao
            titulo={`Enviar a lista à ${salva.startup}?`}
            efeito={efeitoDoEnvio(salva.itens)}
            acao="Enviar lista"
            confirmar={enviar}
            origem={confirmacao}
            destino={avisoDeEnvio}
            aoFechar={() => setConfirmacao(undefined)}
          />
        )}
      </main>
    </>
  )
}
