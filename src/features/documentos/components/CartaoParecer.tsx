import { CalendarBlank } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { textoDoPrazo } from "@/features/documentos/components/FaixaSituacao"
import type { Parecer } from "@/features/documentos/tipos"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { formatarDataExtenso } from "@/lib/formatters"

/** O servidor grava "Mentoria" quando a pessoa ainda não informou o nome. */
const deQuem = (autoria: string) => (autoria === "Mentoria" ? "da mentoria" : `de ${autoria}, da mentoria,`)

/** `vigente`: os ajustes ainda são da startup, e o prazo diz o que fazer. Nos demais, ele é só o registro. */
export function CartaoParecer({ parecer: { resultado, orientacao, prazo, autoria, data }, vigente = false }: { parecer: Parecer; vigente?: boolean }) {
  return (
    <article className="flex w-full flex-col items-start gap-3 rounded-card border border-borda bg-superficie p-5">
      <EtiquetaSituacao situacao={resultado} />
      <p className="max-w-full whitespace-pre-line wrap-anywhere">{orientacao}</p>
      {prazo && (
        <p className="flex items-center gap-2 font-semibold">
          <CalendarBlank size={20} aria-hidden className="shrink-0" />
          {vigente ? textoDoPrazo(prazo) : `Prazo dos ajustes: ${formatarDataExtenso(prazo)}`}
        </p>
      )}
      <p className="max-w-full text-sm wrap-anywhere text-texto-suave">
        Parecer {deQuem(autoria)} em {formatarDataExtenso(data)}
      </p>
    </article>
  )
}

/** Do mais novo ao mais antigo, como a API devolve. */
export function Historico({ titulo, pareceres, children }: { titulo: string; pareceres: Parecer[]; children?: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex w-full flex-col gap-3">
      <h2 className="text-lg font-semibold">{titulo}</h2>
      {children}
      {pareceres.map((parecer) => (
        <CartaoParecer key={parecer.id} parecer={parecer} />
      ))}
    </section>
  )
}
