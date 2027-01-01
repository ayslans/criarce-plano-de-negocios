"use client"

import { useQuery, type QueryKey, type UseQueryResult } from "@tanstack/react-query"
import { useEffect, useRef } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import type { TipoConta } from "@/features/conta/cliente-conta"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"
import { SessaoExpiradaError } from "@/lib/api"

type Releitura = { staleTime?: number; gcTime?: number; refetchOnWindowFocus?: boolean; refetchOnReconnect?: boolean; enabled?: boolean; structuralSharing?: boolean }

export const useLeitura = <T,>(queryKey: QueryKey, queryFn: () => Promise<T>, retry = repetirConsulta, releitura: Releitura = {}) =>
  useQuery({
    // Sem conexão, o padrão do Query deixaria a leitura em espera, sem avisar. O modo "always" desliga a releitura quando a rede volta.
    networkMode: "always",
    refetchOnReconnect: true,
    ...releitura,
    queryKey,
    queryFn,
    retry,
  })

type Props = {
  leitura: Pick<UseQueryResult, "data" | "error" | "isFetching" | "isFetchedAfterMount" | "refetch">
  variante: TipoConta
  carregando?: string
  falha: string
}

/** No lugar da tela enquanto a leitura não chega: carregamento, falha com nova tentativa ou ida à entrada. */
export function EsperaDaLeitura({ leitura, variante, carregando = "Carregando", falha }: Props) {
  const { data, error, isFetching, isFetchedAfterMount, refetch } = leitura
  const sessaoExpirada = error instanceof SessaoExpiradaError
  const pendencia = useSessaoExpirada(sessaoExpirada)
  const tentar = useRef<HTMLButtonElement>(null)

  // Só ao montar: já com a falha, ela tomou o lugar de uma tela, que levou o foco junto. Ao abrir a página, a falha vem depois
  // de "Carregando", e o foco não se move.
  useEffect(() => {
    if (document.activeElement === document.body) tentar.current?.focus()
  }, [])

  // Já lida, a tela espera por outra leitura. `null` é a resposta de quem perdeu o acesso.
  const lida = Boolean(data) && !error
  // A nova tentativa zera o erro: isFetchedAfterMount mantém o aviso e o botão na tela enquanto ela dura.
  if (lida || !isFetchedAfterMount || (sessaoExpirada && !pendencia))
    return (
      <main className={CORPO_TELA}>
        <p role="status" className="text-texto-suave">
          {carregando}
        </p>
      </main>
    )

  return (
    <>
      <BarraJornada variante={variante} />
      <main className={CORPO_TELA}>
        {sessaoExpirada && pendencia ? (
          <AvisoPendencias pendencia={pendencia} />
        ) : (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-negativo">{falha}</p>
            <Button ref={tentar} variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={isFetching} focusableWhenDisabled onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        )}
      </main>
    </>
  )
}
