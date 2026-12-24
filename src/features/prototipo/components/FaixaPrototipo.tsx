"use client"

import { useRef } from "react"
import { Button } from "@/components/ui/button"
import { recomecar, useGravacao } from "@/features/prototipo/store"
import { caminhoPublico } from "@/lib/caminho-publico"

export function FaixaPrototipo() {
  const dialogo = useRef<HTMLDialogElement>(null)
  const continuar = useRef<HTMLButtonElement>(null)
  const { falhou } = useGravacao()

  function perguntar() {
    dialogo.current?.showModal()
    // Sem isto, o foco abriria na ação que apaga.
    continuar.current?.focus()
  }

  function confirmar() {
    recomecar()
    // Página inteira: descarta o que estava na memória, inclusive o cache do Query.
    window.location.assign(caminhoPublico("/entrar/"))
  }

  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-b border-borda bg-superficie px-4 text-sm font-semibold text-texto sm:px-6 print:hidden">
      <span>Protótipo com dados fictícios</span>
      <button
        type="button"
        onClick={perguntar}
        className="min-h-11 cursor-pointer underline decoration-destaque underline-offset-4"
      >
        Recomeçar
      </button>
      {falhou && (
        <p role="alert" className="w-full pb-2 text-negativo">
          Este navegador não está guardando as alterações. Elas valem só até a página ser recarregada.
        </p>
      )}
      <dialog
        ref={dialogo}
        aria-labelledby="recomecar-titulo"
        className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-card border border-borda bg-superficie-elevada p-5 text-texto backdrop:bg-black/60"
      >
        <h2 id="recomecar-titulo" className="text-lg font-semibold">
          Recomeçar o protótipo?
        </h2>
        <p className="mt-2 font-normal text-texto-suave">O que você preencheu neste protótipo volta aos dados iniciais.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button className="min-h-11" onClick={confirmar}>
            Recomeçar
          </Button>
          <Button ref={continuar} variant="outline" className="min-h-11" onClick={() => dialogo.current?.close()}>
            Continuar aqui
          </Button>
        </div>
      </dialog>
    </div>
  )
}
