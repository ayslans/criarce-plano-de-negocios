import { SignOut } from "@phosphor-icons/react"
import Image from "next/image"
import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
import { caminhoPublico } from "@/lib/caminho-publico"
import type { ReactNode } from "react"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { telaPorSlug } from "@/lib/etapas"

const estiloLink = "rounded underline-offset-4 hover:text-texto hover:underline focus-visible:outline-2 focus-visible:outline-acao"

const Marca = () => (
  <div className="flex shrink-0 items-center gap-2">
    <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={40} height={40} className="h-9 w-auto sm:h-10" priority />
    <span className="text-sm font-bold">Plano de Negócios</span>
  </div>
)

export function Topbar({ planId, slug, menu }: { planId: string; slug: string; menu?: ReactNode }) {
  const posicao = telaPorSlug(slug)
  return (
    <header data-barra-fixa="topo" className="sticky top-0 z-30 flex items-center gap-3 border-b border-borda bg-fundo/95 px-4 py-2.5 backdrop-blur sm:px-6 lg:static lg:bg-fundo lg:py-3 print:hidden">
      {menu}
      {posicao ? (
        <nav aria-label="Trilha" className="min-w-0 truncate text-sm text-texto-suave">
          <Link href="/planos" className={estiloLink}>Início</Link>
          {" › "}
          <Link href={`/planos/${planId}/${posicao.etapa.telas[0].slug}`} className={estiloLink}>
            {`Etapa ${posicao.etapa.numero} `}
            <span className="hidden sm:inline">{`· ${posicao.etapa.nome}`}</span>
          </Link>
          {" › "}
          <span aria-current="page">{posicao.tela.nome}</span>
        </nav>
      ) : (
        <Marca />
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {posicao ? (
          <>
            <span className="hidden text-sm font-bold sm:inline">Plano de Negócios</span>
            <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={40} height={40} className="h-9 w-auto sm:h-10" priority />
          </>
        ) : (
          // Sem a barra lateral, o tema fica no topo.
          <ThemeToggle />
        )}
        {/* A entrada é de demonstração (sem sessão): sair só volta para a tela de entrada. */}
        <Link href="/entrar" aria-label="Sair" className={buttonVariants({ variant: "outline", className: "size-11 px-0 sm:size-auto sm:min-h-10 sm:px-4" })}>
          <SignOut size={18} aria-hidden />
          <span className="hidden sm:inline">Sair</span>
        </Link>
      </div>
    </header>
  )
}
