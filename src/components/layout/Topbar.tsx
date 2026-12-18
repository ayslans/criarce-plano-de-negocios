import Image from "next/image"
import { telaPorSlug } from "@/lib/etapas"

export function Topbar({ slug }: { slug: string }) {
  const posicao = telaPorSlug(slug)
  return (
    <header className="flex items-center gap-4 border-b border-borda px-6 py-3 print:hidden">
      <p className="text-sm text-texto-suave print:hidden">
        {posicao ? `Etapa ${posicao.etapa.numero} · ${posicao.etapa.nome} › ${posicao.tela.nome}` : "Plano de Negócios"}
      </p>
      <div className="ml-auto flex items-center gap-2">
        <span className="font-heading text-sm font-bold">Plano de Negócios</span>
        <Image src="/logo-criarce.webp" alt="CriarCE" width={40} height={40} className="h-10 w-auto" priority />
      </div>
    </header>
  )
}

