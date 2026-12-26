"use client"

import { useInfiniteQuery } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import type { Mudanca, ServicoDaLista } from "@/features/lista/tipos"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { formatarDataHora } from "@/lib/formatters"

const CAMPOS: Record<string, string> = { item: "Nome", quantidade: "Quantidade", especificacoes: "Especificações", referencia: "Link ou modelo" }

export const totalDeItens = (total: number) => (total === 1 ? "1 item" : `${total} itens`)

/** O que mudou e, quando houver, o valor anterior e o novo. */
function descrever({ tipo, item, campo, antes, depois }: Mudanca): [string, string?] {
  switch (tipo) {
    case "incluido":
      return [`Item incluído: ${item}`]
    case "retirado":
      return [`Item removido: ${item}`]
    case "envio":
      return ["Lista enviada à startup", totalDeItens(Number(depois))]
    case "pedido":
      return [`Pesquisa preparada para ${item}`, depois]
    case "preco":
      return campo ? [`Preço de ${item}, ${campo}`, `De ${antes} para ${depois}, em nova pesquisa`] : [`Preços de ${item}`, "Pesquisa concluída, sem mudança nas ofertas"]
    case "oferta":
      return [`Oferta para ${item}, ${campo}`, depois ? `Incluída, por ${depois}` : `Retirada. O preço era ${antes}`]
    case "campo": {
      const titulo = `${CAMPOS[campo!]} de ${item}`
      if (antes && depois) return [titulo, `De ${antes} para ${depois}`]
      return [titulo, depois ? `Incluído: ${depois}` : `Apagado: ${antes}`]
    }
  }
}

type Props = {
  id: string
  startup: string
  servico: ServicoDaLista
  /** A versão na tela: quando muda, há o que reler. */
  versao: number | null
}

/** Só para consulta, da mais nova à mais antiga. */
export function HistoricoDaLista({ id, startup, servico, versao }: Props) {
  const leitura = useInfiniteQuery({
    queryKey: ["historico-da-lista", startup],
    queryFn: ({ pageParam }) => servico.historico(pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: ({ proxima }) => proxima ?? undefined,
    networkMode: "always",
    retry: repetirConsulta,
    staleTime: 0,
    gcTime: 0,
  })
  const { data, isError, isFetching, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = leitura

  const lida = useRef(versao)
  useEffect(() => {
    if (lida.current === versao) return
    lida.current = versao
    void refetch()
  }, [versao, refetch])

  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])

  const mudancas = data?.pages.flatMap(({ alteracoes }) => alteracoes.flatMap(({ mudancas, ...alteracao }) => mudancas.map((mudanca, i) => ({ ...alteracao, mudanca, i }))))
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="flex min-w-0 flex-col items-start gap-3 rounded-card border border-borda bg-superficie p-5">
      <h2 id={`${id}-titulo`} ref={titulo} tabIndex={-1} className="text-lg font-semibold outline-none">
        Histórico de alterações
      </h2>
      {!mudancas && !isError && (
        <p role="status" className="text-texto-suave">
          Carregando histórico
        </p>
      )}
      {mudancas?.length === 0 && <p>Nenhuma alteração ainda.</p>}
      {mudancas && mudancas.length > 0 && (
        <ul className="w-full">
          {mudancas.map(({ versao, autoria, data, mudanca, i }) => {
            const [oQue, valores] = descrever(mudanca)
            return (
              <li key={`${versao}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-borda py-2">
                <div className="min-w-0 flex-[1_1_280px] wrap-anywhere">
                  <strong className="font-semibold">{oQue}</strong>
                  {valores && <p>{valores}</p>}
                </div>
                <span className="text-sm text-texto-suave">
                  {autoria}, {formatarDataHora(data)}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {isError && (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-negativo">Não foi possível carregar o histórico.</p>
          <Button variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={isFetching} focusableWhenDisabled onClick={() => void (data ? fetchNextPage() : refetch())}>
            Tentar novamente
          </Button>
        </div>
      )}
      {hasNextPage && !isError && (
        <Button variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={isFetchingNextPage} focusableWhenDisabled onClick={() => void fetchNextPage()}>
          Ver alterações anteriores
        </Button>
      )}
    </section>
  )
}
