"use client"

import { Dialog } from "@base-ui/react/dialog"
import { useMutation } from "@tanstack/react-query"
import { useRef, useState, type RefObject } from "react"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { Button } from "@/components/ui/button"

type Props = {
  titulo: string
  efeito: string
  acao: string
  recusar?: string
  confirmar: () => Promise<void>
  /** Botão que abriu a confirmação: recebe o foco quando a pessoa volta, se ainda estiver na tela. */
  origem: HTMLElement
  /** Recebe o foco depois da ação, que costuma tirar a origem da tela. Sem controles dentro: eles receberiam o foco no lugar. */
  destino: RefObject<HTMLElement | null>
  aoFechar: () => void
}

/** Pergunta antes de encerrar algo e diz o efeito. Aparece aberta: quem usa a monta ao pedir e a retira em `aoFechar`. */
export function Confirmacao({ titulo, efeito, acao, recusar = "Voltar", confirmar, origem, destino, aoFechar }: Props) {
  const painel = useRef<HTMLDivElement>(null)
  // Com valor, a confirmação está fechando, e o foco vai para ele.
  const [foco, setFoco] = useState<HTMLElement | null>(null)
  const pedido = useMutation({ mutationFn: confirmar, networkMode: "always", onSuccess: () => setFoco(destino.current) })

  return (
    <Dialog.Root
      open={!foco}
      // Com o pedido em andamento a confirmação fica, para que uma falha não passe sem aviso.
      onOpenChange={(abrir) => !abrir && !pedido.isPending && setFoco(origem.isConnected ? origem : destino.current)}
      onOpenChangeComplete={(abrir) => !abrir && aoFechar()}
      // O segundo clique de um clique duplo no botão de origem fecharia a confirmação.
      disablePointerDismissal
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50 transition-opacity duration-200 ease-padrao data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup
          ref={painel}
          initialFocus={painel}
          finalFocus={() => foco}
          className="esmaecer-suave fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] -translate-1/2 gap-4 overflow-y-auto rounded-card border border-borda bg-superficie-elevada p-5 text-texto transition-opacity duration-200 ease-padrao outline-none data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
        >
          <Dialog.Title className="min-w-0 text-lg font-semibold wrap-anywhere">{titulo}</Dialog.Title>
          <Dialog.Description>{efeito}</Dialog.Description>
          <AvisoFalha erro={pedido.error} acao="concluir" />
          <div className="flex flex-wrap gap-x-4 gap-y-3">
            <Button className="min-h-11 aria-disabled:opacity-50" disabled={pedido.isPending} focusableWhenDisabled onClick={() => pedido.mutate()}>
              {acao}
            </Button>
            <Dialog.Close disabled={pedido.isPending} render={<Button variant="outline" className="min-h-11" />}>
              {recusar}
            </Dialog.Close>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
