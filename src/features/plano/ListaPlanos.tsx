"use client"

import { FileText, Plus } from "@phosphor-icons/react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { formatarData } from "@/lib/formatters"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { usePlanStore } from "@/stores/usePlanStore"
import { clientePlanos, IDS_DEMO, irParaEntrada, modoDemo, repetirConsulta, SessaoExpiradaError } from "@/features/plano/cliente-planos"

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
  const planoPendente = usePlanStore((s) => (s.dirty.size > 0 ? s.plano?.id : undefined))

  // Com edições pendentes a navegação completa as apagaria: nesse caso a tela só avisa.
  useEffect(() => {
    if (sessaoExpirada && !planoPendente) irParaEntrada()
  }, [sessaoExpirada, planoPendente])

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="titulo-destaque text-2xl sm:text-3xl">Planos de negócios</h1>
        <Button onClick={() => novo.mutate()} disabled={novo.isPending}>
          <Plus size={16} aria-hidden />
          Novo plano
        </Button>
      </div>
      {modoDemo && (
        <p className="rounded-xl border border-borda bg-superficie px-4 py-3 text-sm text-texto-suave">
          Versão de demonstração: os planos ficam salvos apenas neste navegador, até {IDS_DEMO.length} por vez.
        </p>
      )}
      {sessaoExpirada && planoPendente ? (
        <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border border-borda bg-superficie px-4 py-3 text-sm">
          <p className="text-negativo">Sua sessão expirou e há alterações não salvas. Entre de novo em outra aba e volte ao plano para salvar.</p>
          <LinkEntrarEmOutraAba />
          <Link href={`/planos/${planoPendente}/capa`} className="font-semibold underline underline-offset-4">
            Voltar ao plano
          </Link>
        </div>
      ) : (
        <>
          {novo.isError && <p role="alert" className="text-negativo">{modoDemo ? novo.error.message : "Não foi possível criar o plano."}</p>}
          {isError && <p role="alert" className="text-negativo">Não foi possível carregar os planos.</p>}
        </>
      )}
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
