"use client"

import { ArrowLeft, ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button, buttonVariants } from "@/components/ui/button"
import { proximaTela, telaAnterior } from "@/lib/etapas"

type Props = { slug: string; planId: string; aoSalvar?: () => Promise<boolean | void> | boolean | void }

export function WizardNavigation({ slug, planId, aoSalvar }: Props) {
  const router = useRouter()
  const anterior = telaAnterior(slug)
  const proxima = proximaTela(slug)

  const salvarEContinuar = async () => {
    const valido = await aoSalvar?.()
    if (valido === false) return
    if (proxima) router.push(`/planos/${planId}/${proxima.tela.slug}`)
  }

  return (
    <div className="flex justify-end gap-2 px-6 py-4 print:hidden">
      {anterior && (
        <Link href={`/planos/${planId}/${anterior.tela.slug}`} className={buttonVariants({ variant: "outline" })}>
          <ArrowLeft size={16} aria-hidden />
          Voltar
        </Link>
      )}
      <Button onClick={salvarEContinuar}>
        {proxima ? "Salvar e continuar" : "Salvar"}
        {proxima && <ArrowRight size={16} aria-hidden />}
      </Button>
    </div>
  )
}

