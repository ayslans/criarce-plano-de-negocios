"use client"

import { FileText, Plus } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { formatarData } from "@/lib/formatters"
import type { ResumoPlano } from "@/server/plan-repository"
import type { BusinessPlan } from "@/types/business-plan"

const listar = async (): Promise<ResumoPlano[]> => {
  const resposta = await fetch("/api/plans")
  if (!resposta.ok) throw new Error("Falha ao listar planos")
  return resposta.json()
}

const criar = async (nome: string): Promise<BusinessPlan> => {
  const resposta = await fetch("/api/plans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nome }),
  })
  if (!resposta.ok) throw new Error("Falha ao criar plano")
  return resposta.json()
}

export function ListaPlanos() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { data: planos, isPending, isError } = useQuery({ queryKey: ["plans"], queryFn: listar })
  const novo = useMutation({
    mutationFn: () => criar("Novo plano"),
    onSuccess: (plano) => {
      void queryClient.invalidateQueries({ queryKey: ["plans"] })
      router.push(`/planos/${plano.id}/capa`)
    },
  })

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="titulo-destaque text-2xl sm:text-3xl">Planos de negócios</h1>
        <Button onClick={() => novo.mutate()} disabled={novo.isPending}>
          <Plus size={16} aria-hidden />
          Novo plano
        </Button>
      </div>
      {novo.isError && <p role="alert" className="text-negativo">Não foi possível criar o plano.</p>}
      {isError && <p role="alert" className="text-negativo">Não foi possível carregar os planos.</p>}
      {isPending && <p className="text-texto-suave">Carregando planos</p>}
      {planos?.length === 0 && <p className="text-texto-suave">Nenhum plano ainda. Crie o primeiro.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {planos?.map((plano) => (
          <li key={plano.id}>
            <Link
              href={`/planos/${plano.id}/capa`}
              className="flex items-center gap-3 rounded-xl border border-borda bg-superficie p-4 transition-[transform,border-color] duration-300 ease-padrao hover:-translate-y-1 hover:border-destaque motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <FileText size={28} weight="duotone" aria-hidden className="text-acao" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">{plano.nome}</span>
                <span className="text-sm tabular-nums text-texto-suave">Atualizado em {formatarData(plano.atualizadoEm)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
