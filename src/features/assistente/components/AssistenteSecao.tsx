"use client"

import { Dialog } from "@base-ui/react/dialog"
import { Sparkle, X } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { useFormContext, type FieldValues } from "react-hook-form"
import { useSalvarRascunho, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { Button } from "@/components/ui/button"
import { BLOCOS, VERSAO_CONSENTIMENTO, type BlocoAssistido, type BlocoId, type Rascunho } from "@/features/assistente/blocos"
import {
  consentir,
  consultarAssistente,
  ErroAssistente,
  pedirSugestao,
  retirarConsentimento,
  type EstadoAssistente,
} from "@/features/assistente/cliente"
import { RevisaoSugestoes } from "@/features/assistente/components/RevisaoSugestoes"
import { modoDemo, repetirConsulta } from "@/features/plano/cliente-planos"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { SessaoExpiradaError } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const CHAVE = ["assistente"]
const FALHA_DE_REDE = "Não foi possível falar com o assistente. Confira sua conexão e tente de novo."

type ItemLista = { texto: string }

// `isPending` só chega à tela depois do segundo clique de um clique duplo, e cada pedido é pago.
const umaVez = (acao: () => void) => (evento: MouseEvent) => {
  if (evento.detail < 2) acao()
}

/** Botão "Sugerir com IA" do cartão. Só aparece com a edição aberta e quando o servidor informa que a IA está disponível. */
export function AssistenteSecao({ bloco }: { bloco: BlocoId }) {
  const { data: estado } = useQuery({
    queryKey: CHAVE,
    queryFn: consultarAssistente,
    enabled: !modoDemo,
    retry: repetirConsulta,
  })
  const leitura = useSomenteLeitura()
  return estado?.disponivel && !leitura ? <DialogoAssistente bloco={bloco} consentido={estado.consentido} /> : null
}

function DialogoAssistente({ bloco, consentido }: { bloco: BlocoId; consentido: boolean }) {
  const { titulo, campos }: BlocoAssistido = BLOCOS[bloco]
  const { getValues, setValue } = useFormContext<FieldValues>()
  const salvarRascunho = useSalvarRascunho()
  const planoId = usePlanStore((s) => s.plano?.id)
  const queryClient = useQueryClient()
  const [aberto, setAberto] = useState(false)
  const painel = useRef<HTMLDivElement>(null)
  const cancelar = useRef<AbortController>(null)

  const guardarEstado = (estado: Partial<EstadoAssistente>) =>
    queryClient.setQueryData<EstadoAssistente>(CHAVE, (atual) => atual && { ...atual, ...estado })

  // Na FOFA, cada item do formulário é um objeto { texto }.
  const lerTextos = (id: string): string[] => {
    const valor = getValues(id) as string | ItemLista[]
    const textos = Array.isArray(valor) ? valor.map((i) => i.texto) : [valor]
    return textos.filter((t) => t.trim())
  }
  const lerAtuais = (): Rascunho => Object.fromEntries(campos.map(({ id }) => [id, lerTextos(id)]))

  const sugestao = useMutation({
    mutationFn: () => {
      cancelar.current = new AbortController()
      // A API recusa mais de 30 textos por campo.
      const rascunho = Object.fromEntries(Object.entries(lerAtuais()).map(([id, textos]) => [id, textos.slice(0, 30)]))
      return pedirSugestao(planoId!, bloco, rascunho, cancelar.current.signal)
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

  const aplicar = (escolhidos: Rascunho) => {
    for (const { id, lista } of campos) {
      const textos = escolhidos[id]
      if (!textos) continue
      const valor = lista ? [...lerTextos(id), ...textos].map((texto) => ({ texto })) : textos[0]
      setValue(id, valor, { shouldDirty: true, shouldValidate: true })
    }
    salvarRascunho()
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

          <div role="status" className={fase === "carregando" ? "px-5 py-10 text-center" : "sr-only"}>
            {fase === "carregando" && "Preparando sugestões. Isso pode levar até um minuto."}
          </div>

          {fase === "consentimento" && (
            <Corpo>
              <Dialog.Description>
                Para sugerir textos, o CriarCE envia à OpenAI, empresa que processa dados fora do Brasil, o resumo do negócio, o setor e o
                que você já escreveu nesta seção. Dados dos empreendedores, valores financeiros e as demais seções não são enviados.
                E-mails, telefones, documentos e valores em reais são ocultados antes do envio. Evite escrever nomes de pessoas nesses
                campos. Você pode retirar o consentimento quando quiser.
              </Dialog.Description>
            </Corpo>
          )}

          {fase === "revisao" && sugestao.data && (
            <RevisaoSugestoes campos={campos} atuais={lerAtuais()} sugestao={sugestao.data} aplicar={aplicar} />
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
