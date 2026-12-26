"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Fragment, useEffect, useState, type ReactNode } from "react"
import { ProvedorLeitura, useSomenteLeitura } from "@/components/shared/contexto-rascunho"
import { buttonVariants } from "@/components/ui/button"
import { FaixaSituacao } from "@/features/documentos/components/FaixaSituacao"
import { usePausado, useSituacaoDoPlano } from "@/features/documentos/situacao"
import { irParaEntrada, modoDemo } from "@/features/plano/cliente-planos"
import { useAutosave, usePlano } from "@/features/plano/hooks"
import { manterToken, SessaoExpiradaError } from "@/lib/api"
import { lerPendencias } from "@/stores/pendencias"
import { usePlanStore } from "@/stores/usePlanStore"

/** Carrega o plano da rota, hidrata a store e liga o salvamento automático. */
export function PlanoCarregado({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>()
  // Só a falha do primeiro carregamento troca a tela: um refetch que falha não tira a pessoa da edição.
  const { isLoadingError, isPending, error } = usePlano(id)
  const hidratado = usePlanStore((s) => s.plano?.id === id)
  const revisao = usePlanStore((s) => s.revisao)
  const porSalvar = usePlanStore((s) => s.plano?.id === id && s.dirty.size > 0)
  // O texto por salvar aparece mesmo sem a leitura, para poder ser copiado. Uma vez na tela, salvar não o tira dela.
  const [comTexto, setComTexto] = useState(false)
  if (porSalvar && !comTexto) setComTexto(true)
  useAutosave(id)
  const documento = useSituacaoDoPlano(id)
  // No protótipo, quem pausa é a moldura do plano.
  const pausadoAcima = useSomenteLeitura()
  const pausado = usePausado(id) || pausadoAcima

  // A demonstração não tem servidor nem token.
  useEffect(() => (modoDemo ? undefined : manterToken()), [])

  useEffect(() => {
    // Com edições pendentes, deste ou de outro plano, sair da página as perderia.
    if (isLoadingError && error instanceof SessaoExpiradaError && lerPendencias().length === 0) irParaEntrada()
  }, [isLoadingError, error])

  if (isLoadingError && !comTexto) {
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
  if ((isPending && !comTexto) || !hidratado) return <p className="text-texto-suave">Carregando plano</p>
  return (
    <ProvedorLeitura value={pausado}>
      {documento && (
        <div className="mb-6 empty:hidden print:hidden">
          <FaixaSituacao {...documento} />
        </div>
      )}
      <Fragment key={revisao}>{children}</Fragment>
    </ProvedorLeitura>
  )
}
