import Image from "next/image"
import Link from "next/link"
import { BotaoSair } from "@/components/layout/BotaoSair"
import { modoDemo } from "@/features/plano/cliente-planos"
import { caminhoPublico } from "@/lib/caminho-publico"
import type { ReactNode } from "react"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { telaPorSlug } from "@/lib/etapas"
import { cn } from "@/lib/utils"

const estiloLink = "rounded underline-offset-4 hover:text-texto hover:underline focus-visible:outline-2 focus-visible:outline-acao"

const nome = modoDemo ? "Jornada Hard" : "Plano de Negócios"

// Protótipo: barra grafite; "dark" dá a cada grupo as cores legíveis sobre ela, sem afetar o ícone do tema.
const sobreGrafite = modoDemo ? "dark text-texto" : undefined

const Marca = () => (
  <div className={cn("flex shrink-0 items-center gap-2", sobreGrafite)}>
    <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={40} height={40} className="h-9 w-auto sm:h-10" priority />
    <span className="text-sm font-bold">{nome}</span>
  </div>
)

export function Topbar({ planId, slug, menu }: { planId: string; slug: string; menu?: ReactNode }) {
  const posicao = telaPorSlug(slug)
  return (
    <header
      data-barra-fixa="topo"
      className={cn(
        "sticky top-0 z-30 flex items-center gap-3 border-b border-borda bg-fundo/95 px-4 py-2.5 backdrop-blur sm:px-6 lg:static lg:bg-fundo lg:py-3 print:hidden",
        modoDemo && "fio-logo border-b-0 bg-grafite pb-[13px] lg:bg-grafite lg:pb-[15px]",
      )}
    >
      {menu && <div className={cn("contents", sobreGrafite)}>{menu}</div>}
      {posicao ? (
        <nav aria-label="Trilha" className={cn("min-w-0 truncate text-sm text-texto-suave", modoDemo && "dark")}>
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
            <span className={cn("hidden text-sm font-bold sm:inline", sobreGrafite)}>{nome}</span>
            <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={40} height={40} className="h-9 w-auto sm:h-10" priority />
          </>
        ) : (
          // Sem a barra lateral, o tema fica no topo.
          <ThemeToggle className={modoDemo ? "border-white/50 text-white hover:text-white" : undefined} />
        )}
        <div className={cn("contents", sobreGrafite)}>
          <BotaoSair />
        </div>
      </div>
    </header>
  )
}
