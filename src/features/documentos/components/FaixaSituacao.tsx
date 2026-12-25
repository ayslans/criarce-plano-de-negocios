import Link from "next/link"
import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import type { Situacao } from "@/features/documentos/tipos"
import { formatarDataExtenso } from "@/lib/formatters"

const TEXTOS: Partial<Record<Situacao, string>> = {
  "em-avaliacao": "Este documento está em avaliação. A edição volta quando o parecer chegar.",
  aceito: "Este documento foi aceito e fica só para leitura.",
}

/** O dia é o do Ceará, como no servidor. O formato sueco é AAAA-MM-DD. */
const hoje = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza" }).format()

export const textoDoPrazo = (prazo: string) =>
  prazo < hoje()
    ? `O prazo era ${formatarDataExtenso(prazo)}. Você ainda pode ajustar e enviar.`
    : `Faça os ajustes até ${formatarDataExtenso(prazo)}.`

/** Situação do documento no topo das telas do plano. Em preenchimento, não há o que avisar. */
export function FaixaSituacao({ situacao, prazo }: { situacao: Situacao; prazo: string | null }) {
  const texto = situacao === "ajustes" && prazo ? textoDoPrazo(prazo) : TEXTOS[situacao]
  if (!texto) return null
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 rounded-card border border-borda bg-superficie px-4 py-2 text-sm print:hidden">
      <p className="py-2">{texto}</p>
      {situacao === "ajustes" && (
        <Link href="/documentos/plano/parecer" className={ESTILO_LINK}>
          Ver parecer
        </Link>
      )}
    </div>
  )
}
