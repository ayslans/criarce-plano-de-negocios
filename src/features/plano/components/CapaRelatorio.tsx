import Image from "next/image"
import { caminhoPublico } from "@/lib/caminho-publico"
import type { BusinessPlan } from "@/types/business-plan"
import { formatarData } from "@/lib/formatters"

export function CapaRelatorio({ plano }: { plano: BusinessPlan }) {
  const { empresa, cliente } = plano.capa
  return (
    <header className="flex flex-col items-start gap-3 border-b border-borda pb-6">
      <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={64} height={64} className="h-16 w-auto" priority />
      <p className="font-heading text-sm font-semibold uppercase tracking-wide text-texto-suave">Plano de Negócios</p>
      <h1 className="font-heading text-3xl font-extrabold text-texto">{empresa.trim() || plano.nome}</h1>
      {cliente.trim() !== "" && <p className="text-texto">Empreendedor: {cliente}</p>}
      <p className="text-sm text-texto-suave">Atualizado em {formatarData(plano.atualizadoEm)}</p>
    </header>
  )
}
