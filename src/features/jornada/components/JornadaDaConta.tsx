"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, type ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { Button } from "@/components/ui/button"
import { gravarJornada, lerJornada } from "@/features/jornada/cliente-jornada"
import { ContextoJornada } from "@/features/jornada/contexto"
import type { Jornada, LeituraJornada } from "@/features/jornada/tipos"
import { irParaEntrada, repetirConsulta } from "@/features/plano/cliente-planos"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { SessaoExpiradaError } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const queryKey = ["jornada"]
const abrirFase = () => ({ href: "/planos" })

/** Lê a jornada da conta na API. As telas só aparecem com a leitura feita: falha nunca vira "sem perfil". */
export function JornadaDaConta({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { data, error, refetch } = useQuery({ queryKey, queryFn: lerJornada, retry: repetirConsulta })
  const sessaoExpirada = !data && error instanceof SessaoExpiradaError
  const planoPendente = usePlanStore((s) => (s.dirty.size > 0 ? s.plano?.id : undefined))

  // Com edições pendentes a navegação completa as apagaria: nesse caso a tela só avisa.
  useEffect(() => {
    if (sessaoExpirada && !planoPendente) irParaEntrada()
  }, [sessaoExpirada, planoPendente])

  async function salvar(mudanca: Partial<Jornada>) {
    const jornada = await gravarJornada(mudanca)
    // Uma releitura pedida antes da gravação traria o dado antigo de volta.
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<LeituraJornada>(queryKey, (lido) => lido && { ...lido, jornada })
    // O Query avisa os componentes em um timer: sem esta volta, a tela seguinte abriria sem o dado e redirecionaria.
    await new Promise((resolver) => setTimeout(resolver))
  }

  // O dado decide, e não o erro: uma releitura que falha não tira a pessoa do formulário.
  if (data) return <ContextoJornada value={{ ...data, salvar, abrirFase }}>{children}</ContextoJornada>

  if (!error || (sessaoExpirada && !planoPendente))
    return (
      <main className={CORPO_TELA}>
        <p className="text-texto-suave">Carregando sua jornada</p>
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
            <Button variant="outline" className="min-h-11" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        )}
      </main>
    </>
  )
}
