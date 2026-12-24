"use client"

import Link from "next/link"
import { useParams, usePathname, useRouter } from "next/navigation"
import { useEffect, type ReactNode } from "react"
import { buttonVariants } from "@/components/ui/button"
import { ESTILO_LINK } from "@/features/prototipo/components/BarraJornada"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { iniciarPlano } from "@/features/prototipo/store"
import { editavel, planoDaStartup, type Situacao } from "@/features/prototipo/tipos"
import { usePlanStore } from "@/stores/usePlanStore"

export function AvisoLeitura({ situacao }: { situacao: Situacao }) {
  if (editavel(situacao)) return null
  return (
    <p className="rounded-card border border-borda bg-superficie p-4 text-sm">
      {situacao === "aceito" ? "Este documento foi aceito e fica só para leitura." : "Este documento está em avaliação. A edição volta quando o parecer chegar."}
    </p>
  )
}

/** Telas do plano no protótipo: só o plano da startup atual, com a situação no topo e travado fora da edição. */
export function PlanoDoPrototipo({ children }: { children: ReactNode }) {
  const { id, jornada } = useStartupAtual()
  const { id: planoId } = useParams<{ id: string }>()
  const router = useRouter()
  const proprio = planoId === planoDaStartup[id]
  const editado = usePlanStore((s) => s.plano?.id === planoDaStartup[id] && s.dirty.size > 0)
  const { situacao } = jornada.documentos.plano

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
      <div className="print:hidden">
        <AvisoLeitura situacao={situacao} />
        {editavel(situacao) && (
          <p className="text-sm text-texto-suave">
            No protótipo, você experimenta a sugestão da IA no Documento de Requisitos e no Levantamento Técnico.
          </p>
        )}
      </div>
      <Conteudo travado={!editavel(situacao)}>{children}</Conteudo>
    </div>
  )
}

function Conteudo({ travado, children }: { travado: boolean; children: ReactNode }) {
  // O relatório não tem campos, e precisa continuar imprimível.
  const relatorio = usePathname().includes("/relatorio")
  return (
    <fieldset disabled={travado && !relatorio} className="min-w-0">
      {children}
    </fieldset>
  )
}
