"use client"

import { FileText, Plus } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { TituloTela } from "@/components/layout/TituloTela"
import { Button } from "@/components/ui/button"
import { SessaoExpiradaError } from "@/lib/api"
import { formatarData } from "@/lib/formatters"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { AvisoTextoNaoSalvo } from "@/features/plano/components/AvisoTextoNaoSalvo"
import { clientePlanos, repetirConsulta } from "@/features/plano/cliente-planos"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"

const listar = () => clientePlanos.listar()
const criar = (nome: string) => clientePlanos.criar(nome)

export function ListaPlanos() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: planos, isPending, isError, error } = useQuery({ queryKey: ["plans"], queryFn: listar, retry: repetirConsulta })
  const novo = useMutation({
    mutationFn: () => criar("Novo plano"),
    onSuccess: (plano) => {
      void queryClient.invalidateQueries({ queryKey: ["plans"] })
      router.push(`/planos/${plano.id}/capa`)
    },
  })

  const sessaoExpirada = [error, novo.error].some((e) => e instanceof SessaoExpiradaError)
  const planoPendente = useSessaoExpirada(sessaoExpirada)

  const criarPlano = (rotulo: string, icone?: ReactNode) => (
    <Button className="min-h-11" onClick={() => novo.mutate()} disabled={novo.isPending || novo.isSuccess}>
      {icone}
      {rotulo}
    </Button>
  )

  return (
    <>
      <TituloTela>Meus documentos</TituloTela>
      <AvisoTextoNaoSalvo />
      <section className="flex flex-col gap-4">
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">Plano de Negócios</h2>
          {Boolean(planos?.length) && criarPlano("Novo plano", <Plus size={16} aria-hidden />)}
        </div>
        {sessaoExpirada && planoPendente ? (
          <AvisoPendencias planoId={planoPendente} />
        ) : (
          <>
            {novo.isError && <p role="alert" className="text-negativo">Não foi possível criar o plano.</p>}
            {isError && <p role="alert" className="text-negativo">Não foi possível carregar os planos.</p>}
          </>
        )}
        {isPending && <p className="text-texto-suave">Carregando planos</p>}
        {planos?.length === 0 && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-texto-suave">Seu primeiro documento é o Plano de Negócios. Vamos começar?</p>
            {criarPlano("Começar")}
          </div>
        )}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {planos?.map((plano) => (
            <li key={plano.id}>
              <Link
                href={`/planos/${plano.id}/capa`}
                className="flex items-center gap-3 rounded-xl border border-borda bg-superficie p-4 transition-[transform,border-color] duration-300 ease-padrao hover:-translate-y-1 hover:border-destaque motion-reduce:transition-none motion-reduce:hover:translate-y-0"
              >
                <FileText size={28} weight="duotone" aria-hidden className="text-link" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{plano.nome}</span>
                  <span className="text-sm tabular-nums text-texto-suave">Atualizado em {formatarData(plano.atualizadoEm)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
