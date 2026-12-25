import Image from "next/image"
import { caminhoPublico } from "@/lib/caminho-publico"
import type { BusinessPlan } from "@/types/business-plan"
import { formatarData } from "@/lib/formatters"

/** `Titulo` é "p" quando a tela em volta já traz o título principal. */
export function CapaRelatorio({ plano, Titulo }: { plano: BusinessPlan; Titulo: "h1" | "p" }) {
  const { empresa, cliente } = plano.capa
  return (
    // Na impressão a capa ocupa a primeira página inteira, em azul-marinho (.relatorio-capa no globals.css).
    <header className="relatorio-capa flex flex-col items-start gap-3 border-b border-borda pb-6">
      <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={64} height={64} className="h-16 w-auto print:h-20" priority />
      <div className="flex flex-col items-start gap-3 print:mt-auto print:gap-5">
        <p className="relatorio-capa-rotulo font-heading text-sm font-semibold uppercase tracking-wide text-texto-suave">Plano de Negócios</p>
        <Titulo className="font-heading text-3xl font-extrabold text-texto print:text-[44pt] print:leading-[1.05]">{empresa.trim() || plano.nome}</Titulo>
        {cliente.trim() !== "" && <p className="relatorio-capa-faixa text-texto">Empreendedor: {cliente}</p>}
      </div>
      <div className="flex w-full flex-col gap-1 print:mt-auto print:flex-row print:items-end print:justify-between">
        <p className="text-sm text-texto-suave">Atualizado em {formatarData(plano.atualizadoEm)}</p>
        <p className="hidden text-sm font-extrabold uppercase print:block">
          Seu plano que <span className="text-verde-ceara">impulsiona</span> o Ceará
        </p>
      </div>
    </header>
  )
}
