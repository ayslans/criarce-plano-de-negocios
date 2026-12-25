"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useEffect, type ReactNode } from "react"
import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import { ProvedorLeitura } from "@/components/shared/contexto-rascunho"
import { buttonVariants } from "@/components/ui/button"
import { FaixaSituacao } from "@/features/documentos/components/FaixaSituacao"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { iniciarPlano } from "@/features/prototipo/store"
import { editavel, planoDaStartup } from "@/features/prototipo/tipos"
import { usePlanStore } from "@/stores/usePlanStore"

/** Telas do plano no protótipo: só o plano da startup atual, com a situação no topo e travado fora da edição. */
export function PlanoDoPrototipo({ children }: { children: ReactNode }) {
  const { id, jornada } = useStartupAtual()
  const { id: planoId } = useParams<{ id: string }>()
  const router = useRouter()
  const proprio = planoId === planoDaStartup[id]
  const editado = usePlanStore((s) => s.plano?.id === planoDaStartup[id] && s.dirty.size > 0)
  const { situacao, pareceres } = jornada.documentos.plano

  useEffect(() => {
    if (!proprio) router.replace("/planos")
  }, [proprio, router])

  useEffect(() => {
    if (editado) iniciarPlano(id)
  }, [editado, id])

  if (!proprio) return null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
        <EtiquetaSituacao situacao={situacao} />
        <Link href="/planos" className={ESTILO_LINK}>
          Meus documentos
        </Link>
        {editavel(situacao) && (
          <Link href="/documentos/plano/enviar" className={buttonVariants({ variant: "outline", className: "ml-auto min-h-11" })}>
            Enviar ao mentor
          </Link>
        )}
      </div>
      <FaixaSituacao situacao={situacao} prazo={pareceres.at(-1)?.prazo ?? null} />
      {editavel(situacao) && (
        <p className="text-sm text-texto-suave print:hidden">
          No protótipo, você experimenta a sugestão da IA no Documento de Requisitos e no Levantamento Técnico.
        </p>
      )}
      <ProvedorLeitura value={!editavel(situacao)}>{children}</ProvedorLeitura>
    </div>
  )
}
