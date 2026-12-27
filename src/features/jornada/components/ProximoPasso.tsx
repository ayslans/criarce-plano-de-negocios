import { ArrowRight, CalendarBlank } from "@phosphor-icons/react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { textoDoPrazo } from "@/features/documentos/components/FaixaSituacao"
import { nomesDocumento } from "@/features/documentos/tipos"
import type { Proximo } from "@/features/jornada/avanco"
import { FASES } from "@/features/jornada/fases"

type Destino = { href: string; onClick?: () => void }

function passo({ tipo, documento }: Proximo, plano: Destino): { texto: string; acao?: string; destino?: Destino } {
  if (!documento) return { texto: "A equipe do CriarCE registra esta conclusão." }
  const nome = nomesDocumento[documento]
  const destino = documento === "plano" ? plano : { href: `/documentos/${documento}` }
  if (tipo === "parecer")
    return { texto: `O parecer do seu ${nome} chegou, com orientações para os ajustes.`, acao: "Ver parecer", destino: { href: `/documentos/${documento}/parecer` } }
  if (tipo === "continuar") return { texto: `O seu ${nome} está em preenchimento.`, acao: "Continuar", destino }
  return { texto: documento === "plano" ? `O seu primeiro documento é o ${nome}.` : `O próximo é o ${nome}.`, acao: "Começar", destino }
}

export function ProximoPasso({ proximo, plano }: { proximo: Proximo; plano: Destino }) {
  const { fase, prazo, documento } = proximo
  const { texto, acao, destino } = passo(proximo, plano)
  return (
    <section aria-labelledby="proximo-passo" className="flex flex-col items-start gap-4 rounded-card border border-borda bg-superficie p-5">
      <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="proximo-passo" className="text-lg font-semibold">
          Próximo passo
        </h2>
        <p className="text-sm text-texto-suave">{fase ? `Fase ${fase}, ${FASES[fase - 1].titulo}` : documento && nomesDocumento[documento]}</p>
      </div>
      <p>{texto}</p>
      {prazo && (
        <p className="flex items-center gap-2 font-semibold">
          <CalendarBlank size={20} aria-hidden className="shrink-0" />
          {textoDoPrazo(prazo)}
        </p>
      )}
      {destino && (
        <Link {...destino} className={buttonVariants({ className: "min-h-11" })}>
          {acao}
          <ArrowRight size={16} aria-hidden />
        </Link>
      )}
    </section>
  )
}
