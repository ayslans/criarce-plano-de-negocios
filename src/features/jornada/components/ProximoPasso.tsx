import { ArrowRight, CalendarBlank } from "@phosphor-icons/react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { textoDoPrazo } from "@/features/documentos/components/FaixaSituacao"
import type { Proximo } from "@/features/jornada/avanco"
import { FASES } from "@/features/jornada/fases"

const PASSOS: Record<Proximo["tipo"], { texto: string; acao?: string }> = {
  parecer: { texto: "O parecer do seu Plano de Negócios chegou, com orientações para os ajustes.", acao: "Ver parecer" },
  continuar: { texto: "O seu Plano de Negócios está em preenchimento.", acao: "Continuar" },
  comecar: { texto: "O seu primeiro documento é o Plano de Negócios.", acao: "Começar" },
  criarce: { texto: "A equipe do CriarCE registra esta conclusão." },
}

export function ProximoPasso({ proximo: { tipo, fase, prazo }, plano }: { proximo: Proximo; plano: { href: string; onClick?: () => void } }) {
  const { texto, acao } = PASSOS[tipo]
  const destino = tipo === "parecer" ? { href: "/documentos/plano/parecer" } : plano
  return (
    <section aria-labelledby="proximo-passo" className="flex flex-col items-start gap-4 rounded-card border border-borda bg-superficie p-5">
      <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="proximo-passo" className="text-lg font-semibold">
          Próximo passo
        </h2>
        <p className="text-sm text-texto-suave">{`Fase ${fase}, ${FASES[fase - 1].titulo}`}</p>
      </div>
      <p>{texto}</p>
      {prazo && (
        <p className="flex items-center gap-2 font-semibold">
          <CalendarBlank size={20} aria-hidden className="shrink-0" />
          {textoDoPrazo(prazo)}
        </p>
      )}
      {acao && (
        <Link {...destino} className={buttonVariants({ className: "min-h-11" })}>
          {acao}
          <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </section>
  )
}
