"use client"

import { notifyManager, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import { gravarJornada, lerJornada } from "@/features/jornada/cliente-jornada"
import { ContextoJornada } from "@/features/jornada/contexto"
import type { Jornada, LeituraJornada } from "@/features/jornada/tipos"
import { repetirConsulta } from "@/features/plano/cliente-planos"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { useSessaoExpirada } from "@/features/plano/useSessaoExpirada"
import { SessaoExpiradaError } from "@/lib/api"

const queryKey = ["jornada"]
const abrirFase = () => ({ href: "/planos" })

/** Lê a jornada da conta na API. As telas só aparecem com a leitura feita: falha nunca vira "sem perfil". */
export function JornadaDaConta({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { data, error, isFetching, isFetchedAfterMount, refetch } = useQuery({
    queryKey,
    queryFn: lerJornada,
    retry: repetirConsulta,
    // Sem conexão, o padrão do Query deixaria a leitura em espera, sem avisar. O modo "always" desliga a releitura quando a rede volta.
    networkMode: "always",
    refetchOnReconnect: true,
  })
  const sessaoExpirada = !data && error instanceof SessaoExpiradaError
  const planoPendente = useSessaoExpirada(sessaoExpirada)

  async function salvar(mudanca: Partial<Jornada>) {
    const jornada = await gravarJornada(mudanca)
    // Uma releitura pedida antes da gravação traria o dado antigo de volta.
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<LeituraJornada>(queryKey, (lido) => lido && { ...lido, jornada })
    // O Query agenda o aviso aos componentes: sem esperar por ele, a tela seguinte abriria sem o dado e redirecionaria.
    await new Promise<void>((resolver) => notifyManager.schedule(resolver))
  }

  // O dado decide, e não o erro: uma releitura que falha não tira a pessoa do formulário.
  if (data) return <ContextoJornada value={{ ...data, salvar, abrirFase }}>{children}</ContextoJornada>

  // A nova tentativa zera o erro: isFetchedAfterMount mantém o aviso e o botão na tela enquanto ela dura.
  if (!isFetchedAfterMount || (sessaoExpirada && !planoPendente))
    return (
      <main className={CORPO_TELA}>
        <p role="status" className="text-texto-suave">
          Carregando sua jornada
        </p>
      </main>
    )

  return (
    <>
      <BarraJornada variante="startup" />
      <main className={CORPO_TELA}>
        {sessaoExpirada && planoPendente ? (
          <AvisoPendencias planoId={planoPendente} />
        ) : (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-negativo">Não foi possível carregar sua jornada.</p>
            <Button variant="outline" className="min-h-11 aria-disabled:opacity-50" disabled={isFetching} focusableWhenDisabled onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        )}
      </main>
    </>
  )
}
