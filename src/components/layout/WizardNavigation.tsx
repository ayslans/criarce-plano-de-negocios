"use client"

import { ArrowLeft, ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { estiloAcao } from "@/components/ui/acoes-etapa"
import { Button, buttonVariants } from "@/components/ui/button"
import { usePausado } from "@/features/documentos/situacao"
import { proximaTela, telaAnterior } from "@/lib/etapas"
import { travaPlano } from "@/stores/trava-plano"

type Props = { slug: string; planId: string; aoSalvar?: () => Promise<boolean | void> | boolean | void }

export function WizardNavigation({ slug, planId, aoSalvar }: Props) {
  const router = useRouter()
  const anterior = telaAnterior(slug)
  const proxima = proximaTela(slug)
  const pausado = usePausado(planId)
  const travado = pausado || travaPlano.travado(planId)
  const rotuloFinal = travado ? "Concluir leitura" : "Salvar"
  const rotuloProxima = travado ? "Continuar" : "Salvar e continuar"

  const salvarEContinuar = async () => {
    const valido = travado || (await aoSalvar?.())
    if (valido === false) return
    router.push(proxima ? `/planos/${planId}/${proxima.tela.slug}` : "/planos")
  }

  return (
    // Abaixo de 1024 px as ações ficam fixas no rodapé da tela, respeitando a área segura do aparelho.
    <div data-barra-fixa="base" className="sticky bottom-0 z-20 flex gap-2 border-t border-borda bg-fundo/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:px-6 lg:static lg:justify-end lg:border-t-0 lg:bg-transparent lg:py-4 lg:backdrop-blur-none print:hidden">
      {anterior && (
        <Link href={`/planos/${planId}/${anterior.tela.slug}`} className={buttonVariants({ variant: "outline", className: `${estiloAcao} max-lg:grow` })}>
          <ArrowLeft size={16} aria-hidden />
          Voltar
        </Link>
      )}
      <Button onClick={salvarEContinuar} className={`${estiloAcao} max-lg:grow-2`}>
        {proxima ? rotuloProxima : rotuloFinal}
        {proxima && <ArrowRight size={16} aria-hidden />}
      </Button>
    </div>
  )
}

