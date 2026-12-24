import { CalendarBlank } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import type { Parecer } from "@/features/prototipo/tipos"
import { formatarDataExtenso } from "@/lib/formatters"

export function CartaoParecer({ parecer: { resultado, orientacao, prazo, autoria, data } }: { parecer: Parecer }) {
  return (
    <article className="flex w-full flex-col items-start gap-3 rounded-card border border-borda bg-superficie p-5">
      <EtiquetaSituacao situacao={resultado} />
      <p className="break-words whitespace-pre-line">{orientacao}</p>
      {prazo && (
        <p className="flex items-center gap-2 font-semibold">
          <CalendarBlank size={20} aria-hidden className="shrink-0" />
          Faça os ajustes até {formatarDataExtenso(prazo)}
        </p>
      )}
      <p className="text-sm text-texto-suave">
        Parecer de {autoria}, mentora, em {formatarDataExtenso(data)}
      </p>
    </article>
  )
}

/** Do mais novo para o mais antigo. */
export function Historico({ titulo, pareceres, children }: { titulo: string; pareceres: Parecer[]; children?: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex w-full flex-col gap-3">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {children}
      {pareceres.toReversed().map((parecer, i) => (
        <CartaoParecer key={pareceres.length - i} parecer={parecer} />
      ))}
    </section>
  )
}
