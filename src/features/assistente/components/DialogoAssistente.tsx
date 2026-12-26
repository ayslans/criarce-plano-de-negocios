"use client"

import { Dialog } from "@base-ui/react/dialog"
import { Sparkle, X } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { VERSAO_CONSENTIMENTO, type CampoAssistido, type Rascunho } from "@/features/assistente/blocos"
import {
  consentir,
  consultarAssistente,
  ErroAssistente,
  retirarConsentimento,
  type EstadoAssistente,
  type Sugestao,
} from "@/features/assistente/cliente"
import { RevisaoSugestoes } from "@/features/assistente/components/RevisaoSugestoes"
import { modoDemo, repetirConsulta } from "@/features/plano/cliente-planos"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { SessaoExpiradaError } from "@/lib/api"

export const CHAVE_ASSISTENTE = ["assistente"]
const FALHA_DE_REDE = "Não foi possível falar com o assistente. Confira sua conexão e tente de novo."

// `isPending` só chega à tela depois do segundo clique de um clique duplo, e cada pedido é pago.
const umaVez = (acao: () => void) => (evento: MouseEvent) => {
  if (evento.detail < 2) acao()
}

/** `undefined` sem a IA no servidor, na demonstração e enquanto quem chama não precisa dela. */
export function useAssistente(precisa = true) {
  const { data } = useQuery({ queryKey: CHAVE_ASSISTENTE, queryFn: consultarAssistente, enabled: precisa && !modoDemo, retry: repetirConsulta })
  return data?.disponivel ? data : undefined
}

type Props = {
  titulo: string
  campos: readonly CampoAssistido[]
  observacao?: string
  /** Os textos da tela, por id do campo. */
  lerAtuais: () => Rascunho
  pedir: (atuais: Rascunho, signal: AbortSignal) => Promise<Sugestao>
  /** Recebe só os textos marcados. */
  aplicar: (escolhidos: Rascunho) => void
}

/** Botão "Sugerir com IA" e o seu diálogo: consentimento, espera e revisão. Aparece quando a IA está disponível. */
export function DialogoAssistente(props: Props) {
  const estado = useAssistente()
  return estado ? <Dialogo {...props} consentido={estado.consentido} /> : null
}

function Dialogo({ titulo, campos, observacao, lerAtuais, pedir, aplicar, consentido }: Props & { consentido: boolean }) {
  const queryClient = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const painel = useRef<HTMLDivElement>(null)
  const cancelar = useRef<AbortController>(null)

  const guardarEstado = (estado: Partial<EstadoAssistente>) =>
    queryClient.setQueryData<EstadoAssistente>(CHAVE_ASSISTENTE, (atual) => atual && { ...atual, ...estado })

  const sugestao = useMutation({
    // A revisão compara com os textos que foram enviados.
    mutationFn: async () => {
      cancelar.current = new AbortController()
      const atuais = lerAtuais()
      return { atuais, sugestao: await pedir(atuais, cancelar.current.signal) }
    },
    // Autorização retirada em outra aba: volta ao texto de consentimento.
    onError: (erro) => erro instanceof ErroAssistente && erro.status === 403 && guardarEstado({ consentido: false }),
  })
  const aceite = useMutation({
    mutationFn: () => consentir(VERSAO_CONSENTIMENTO),
    // Quem fechou o diálogo enquanto a autorização era registrada não espera mais uma sugestão.
    onSuccess: (estado) => {
      guardarEstado(estado)
      if (painel.current) sugestao.mutate()
    },
  })
  const retirada = useMutation({
    mutationFn: retirarConsentimento,
    onSuccess: (estado) => {
      guardarEstado(estado)
      mudarAbertura(false)
    },
  })

  const mudarAbertura = (abrir: boolean) => {
    if (abrir === aberto) return
    setAberto(abrir)
    // Também ao abrir: o painel não pode mostrar o resultado anterior.
    cancelar.current?.abort()
    for (const pedido of [sugestao, aceite, retirada]) pedido.reset()
    if (abrir && consentido) sugestao.mutate()
  }

  const aplicarEFechar = (escolhidos: Rascunho) => {
    aplicar(escolhidos)
    mudarAbertura(false)
  }

  const erro = retirada.error ?? (consentido ? sugestao.error : aceite.error)
  const fase = !consentido ? "consentimento" : sugestao.isPending ? "carregando" : sugestao.data ? "revisao" : "erro"

  // O botão com foco some na troca de fase: sem isto, o teclado e o leitor de tela perderiam o lugar.
  useEffect(() => {
    painel.current?.focus()
  }, [fase])

  // Sair da etapa com o pedido em andamento.
  useEffect(() => () => cancelar.current?.abort(), [])

  return (
    <Dialog.Root
      open={aberto}
      // O segundo clique de um clique duplo no botão fecharia o diálogo recém-aberto.
      onOpenChange={(abrir, { reason }) => (abrir || reason !== "trigger-press") && mudarAbertura(abrir)}
      disablePointerDismissal
    >
      <Dialog.Trigger
        render={<Button type="button" variant="outline" className="h-11 print:hidden" aria-label={`Sugerir com IA: ${titulo}`} />}
      >
        <Sparkle size={18} weight="fill" aria-hidden />
        Sugerir com IA
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 ease-padrao data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup
          ref={painel}
          initialFocus={painel}
          className="esmaecer-suave fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(42rem,calc(100vw-2rem))] -translate-1/2 flex-col rounded-[var(--raio-card)] border border-borda bg-superficie-elevada text-texto shadow-xl transition-opacity duration-200 ease-padrao outline-none data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 print:hidden"
        >
          <div className="flex items-center justify-between gap-3 border-b border-borda py-2 pr-2 pl-5">
            <Dialog.Title className="min-w-0 font-heading text-lg font-semibold break-words">Sugestões para {titulo}</Dialog.Title>
            <Dialog.Close render={<Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Fechar" />}>
              <X size={20} aria-hidden />
            </Dialog.Close>
          </div>

          {observacao && <p className="border-b border-borda px-5 py-3 text-sm">{observacao}</p>}

          <div role="status" className={fase === "carregando" ? "px-5 py-10 text-center" : "sr-only"}>
            {fase === "carregando" && "Preparando sugestões. Isso pode levar até um minuto."}
          </div>

          {fase === "consentimento" && (
            <Corpo>
              <Dialog.Description>
                Para sugerir textos, o CriarCE envia à OpenAI, empresa que processa dados fora do Brasil, o resumo do negócio, o setor e o
                que você já escreveu na seção em que pedir a sugestão, no Plano de Negócios, no Documento de Requisitos ou no Levantamento
                Técnico. Dados dos empreendedores, valores financeiros e as demais seções não são enviados. E-mails, telefones, documentos e
                valores em reais são ocultados antes do envio. Evite escrever nomes de pessoas nesses campos. Você pode retirar o
                consentimento quando quiser.
              </Dialog.Description>
            </Corpo>
          )}

          {fase === "revisao" && sugestao.data && (
            <RevisaoSugestoes campos={campos} {...sugestao.data} aplicar={aplicarEFechar} />
          )}

          {erro && <Aviso erro={erro} />}

          {fase === "consentimento" && (
            <Acoes>
              <Dialog.Close render={<Button type="button" variant="outline" className="h-11" />}>Agora não</Dialog.Close>
              <Button type="button" className="h-11" disabled={aceite.isPending} onClick={umaVez(aceite.mutate)}>
                Concordo e continuar
              </Button>
            </Acoes>
          )}
          {fase === "erro" && (
            <Acoes>
              <Button type="button" className="h-11" onClick={umaVez(sugestao.mutate)}>
                Tentar novamente
              </Button>
            </Acoes>
          )}

          {consentido && (
            <div className="border-t border-borda px-5 text-center">
              <button
                type="button"
                disabled={retirada.isPending}
                onClick={() => retirada.mutate()}
                className="min-h-11 rounded text-sm text-texto-suave underline underline-offset-4 outline-none hover:text-texto focus-visible:ring-2 focus-visible:ring-foco disabled:opacity-50"
              >
                Retirar consentimento
              </button>
            </div>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

const Corpo = ({ children }: { children: ReactNode }) => <div className="min-h-0 overflow-y-auto px-5 py-4">{children}</div>

const Acoes = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-end gap-3 px-5 pb-4">{children}</div>
)

function Aviso({ erro }: { erro: Error }) {
  const expirada = erro instanceof SessaoExpiradaError
  return (
    <p role="alert" className="px-5 py-4 text-negativo">
      {expirada ? "Sua sessão expirou. " : erro instanceof ErroAssistente ? erro.message : FALHA_DE_REDE}
      {expirada && <LinkEntrarEmOutraAba />}
    </p>
  )
}
