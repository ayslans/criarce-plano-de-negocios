import { SECOES, type TipoDeTexto } from "@/features/documentos/secoes"

/** O Documento de Requisitos ou o Levantamento Técnico, só para leitura. O texto é da startup: aparece como foi escrito. */
export function TextoEnviado({ tipo, secoes }: { tipo: TipoDeTexto; secoes: Record<string, string> }) {
  return (
    <div className="flex min-w-0 flex-col gap-6 rounded-card border border-borda bg-superficie p-5">
      {SECOES[tipo].map(({ campo, titulo }) => (
        <section key={campo} aria-labelledby={`enviado-${campo}`} className="flex flex-col gap-1">
          <h2 id={`enviado-${campo}`} className="text-lg font-semibold">
            {titulo}
          </h2>
          <p className="whitespace-pre-line wrap-anywhere">{secoes[campo]}</p>
        </section>
      ))}
    </div>
  )
}
