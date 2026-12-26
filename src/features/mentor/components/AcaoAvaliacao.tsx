import { ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { nomesDocumento } from "@/features/documentos/tipos"
import type { Avaliacao } from "@/features/mentor/avaliacoes"
import { formatarDataExtenso } from "@/lib/formatters"

/** A data que importa ao mentor e a ação, em "Avaliações" e em "Startups". */
export function AcaoAvaliacao({ avaliacao: { startup, nome, tipo, situacao, enviadoEm, prazo } }: { avaliacao: Avaliacao }) {
  const aguarda = situacao === "em-avaliacao"
  const acao = aguarda ? "Avaliar" : "Ver parecer"
  return (
    <>
      {aguarda && enviadoEm && <p>Enviado em {formatarDataExtenso(enviadoEm)}</p>}
      {situacao === "ajustes" && prazo && <p>Prazo da startup: {formatarDataExtenso(prazo)}</p>}
      <Link
        href={`/mentor/${startup}/${tipo}`}
        aria-label={`${acao}: ${nomesDocumento[tipo]}, ${nome}`}
        className={buttonVariants({ variant: aguarda ? "default" : "outline", className: "min-h-11" })}
      >
        {acao}
        <ArrowRight size={16} aria-hidden />
      </Link>
    </>
  )
}
