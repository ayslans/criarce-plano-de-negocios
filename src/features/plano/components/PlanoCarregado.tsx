"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useRef, type ReactNode } from "react"
import { buttonVariants } from "@/components/ui/button"
import { irParaEntrada, modoDemo } from "@/features/plano/cliente-planos"
import { AvisosConflito } from "@/features/plano/components/AvisoConflito"
import { useAutosave, usePlano } from "@/features/plano/hooks"
import { manterToken, SessaoExpiradaError } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

/** Carrega o plano da rota, hidrata a store e liga o salvamento automático. */
export function PlanoCarregado({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>()
  // Só a falha do primeiro carregamento troca a tela: um refetch que falha não tira a pessoa da edição.
  const { isLoadingError, isPending, error } = usePlano(id)
  const hidratado = usePlanStore((s) => s.plano?.id === id)
  const revisao = usePlanStore((s) => s.revisao)
  const conteudo = useRef<HTMLDivElement>(null)
  useAutosave(id)

  // A demonstração não tem servidor nem token.
  useEffect(() => (modoDemo ? undefined : manterToken()), [])

  useEffect(() => {
    // Com edições pendentes de outro plano, sair da página as perderia.
    if (isLoadingError && error instanceof SessaoExpiradaError && usePlanStore.getState().dirty.size === 0) irParaEntrada()
  }, [isLoadingError, error])

  if (isLoadingError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="inline-flex items-center gap-2 text-negativo">
          <WarningCircle size={20} weight="duotone" aria-hidden />
          Não foi possível abrir este plano.
        </p>
        <Link href="/planos" className={buttonVariants({ variant: "outline" })}>
          Voltar aos planos
        </Link>
      </div>
    )
  }
  if (isPending || !hidratado) return <p className="text-texto-suave">Carregando plano</p>
  return (
    <>
      <AvisosConflito id={id} aoResolver={() => conteudo.current?.focus()} />
      <div key={revisao} ref={conteudo} tabIndex={-1}>
        {children}
      </div>
    </>
  )
}
