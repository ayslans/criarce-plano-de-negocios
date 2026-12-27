import Image from "next/image"
import type { ReactNode } from "react"
import { caminhoPublico } from "@/lib/caminho-publico"
import { formatarData } from "@/lib/formatters"

type Props = {
  /** O nome do documento. */
  rotulo: string
  nome: string
  linha?: string
  atualizadoEm?: Date | string | null
  /** Só no papel. */
  frase?: ReactNode
  /** "p" quando a tela em volta já traz o título principal. */
  Titulo: "h1" | "p"
}

export function CapaRelatorio({ rotulo, nome, linha, atualizadoEm, frase, Titulo }: Props) {
  return (
    // Na impressão a capa ocupa a primeira página inteira, em azul-marinho (.relatorio-capa no globals.css).
    <header className="relatorio-capa flex flex-col items-start gap-3 border-b border-borda pb-6">
      <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={64} height={64} className="h-16 w-auto print:h-20" priority />
      <div className="flex max-w-full flex-col items-start gap-3 print:mt-auto print:gap-5">
        <p className="relatorio-capa-rotulo font-heading text-sm font-semibold uppercase tracking-wide text-texto-suave">{rotulo}</p>
        <Titulo className="font-heading max-w-full text-3xl font-extrabold wrap-anywhere text-texto print:text-[44pt] print:leading-[1.05]">{nome}</Titulo>
        {linha && <p className="relatorio-capa-faixa text-texto">{linha}</p>}
      </div>
      <div className="flex w-full flex-col gap-1 print:mt-auto print:flex-row print:items-end print:justify-between">
        {atualizadoEm && <p className="text-sm text-texto-suave">Atualizado em {formatarData(atualizadoEm)}</p>}
        {frase && <p className="hidden text-sm font-extrabold uppercase print:block">{frase}</p>}
      </div>
    </header>
  )
}
