"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, type ReactNode } from "react"
import { buttonVariants } from "@/components/ui/button"
import { irParaEntrada, SessaoExpiradaError } from "@/features/plano/cliente-planos"
import { useAutosave, usePlano } from "@/features/plano/hooks"
import { usePlanStore } from "@/stores/usePlanStore"

/** Carrega o plano da rota, hidrata a store e liga o salvamento automático. */
export function PlanoCarregado({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>()
  const { isError, isPending, error } = usePlano(id)
  const hidratado = usePlanStore((s) => s.plano?.id === id)
  useAutosave(id)

  useEffect(() => {
    if (error instanceof SessaoExpiradaError) irParaEntrada()
  }, [error])

  if (isError) {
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
  return children
}
