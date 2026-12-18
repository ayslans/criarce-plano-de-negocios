import Image from "next/image"
import { caminhoPublico } from "@/lib/caminho-publico"
import type { ReactNode } from "react"
import { telaPorSlug } from "@/lib/etapas"

export function Topbar({ slug, menu }: { slug: string; menu?: ReactNode }) {
  const posicao = telaPorSlug(slug)
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-borda bg-fundo/95 px-4 py-2.5 backdrop-blur sm:px-6 lg:static lg:bg-fundo lg:py-3 print:hidden">
      {menu}
      <p className="min-w-0 truncate text-sm text-texto-suave">
        {posicao ? (
          <>
            <span className="hidden sm:inline">{`Etapa ${posicao.etapa.numero} · ${posicao.etapa.nome} › ${posicao.tela.nome}`}</span>
            <span className="sm:hidden">{`Etapa ${posicao.etapa.numero} › ${posicao.tela.nome}`}</span>
          </>
        ) : (
          "Plano de Negócios"
        )}
      </p>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="hidden text-sm font-bold sm:inline">Plano de Negócios</span>
        <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={40} height={40} className="h-9 w-auto sm:h-10" priority />
      </div>
    </header>
  )
}
