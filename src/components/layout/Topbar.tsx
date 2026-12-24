import Image from "next/image"
import Link from "next/link"
import { BotaoSair } from "@/components/layout/BotaoSair"
import { caminhoPublico } from "@/lib/caminho-publico"
import type { ReactNode } from "react"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { telaPorSlug } from "@/lib/etapas"
import { cn } from "@/lib/utils"

// O link em linha mede a fonte: 15 px garantem 44 px de alvo; a folga da trilha evita que o corte das reticências esconda o foco.
const estiloLink = "-mx-1.5 rounded px-1.5 py-[15px] underline-offset-4 hover:text-texto hover:underline focus-visible:outline-2 focus-visible:outline-azul-logo"

// "dark": sobre o grafite, os tokens do tema escuro valem nos dois temas. Fica fora do botão de tema, cujo ícone depende do tema real.
const sobreGrafite = "dark text-texto"

const Marca = ({ nomeOcultoNoCelular }: { nomeOcultoNoCelular: boolean }) => (
  <div className={cn("flex shrink-0 items-center gap-2", sobreGrafite)}>
    <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={64} height={64} className="-my-1 -mr-1 -ml-2 size-16 object-contain" priority />
    <strong className={cn("text-base font-extrabold whitespace-nowrap", nomeOcultoNoCelular && "sr-only sm:not-sr-only sm:whitespace-nowrap")}>
      Jornada Hard
    </strong>
  </div>
)

export function Topbar({ planId, slug, menu }: { planId: string; slug: string; menu?: ReactNode }) {
  const posicao = telaPorSlug(slug)
  return (
    <header
      data-barra-fixa="topo"
      className="fio-logo sticky top-0 z-30 flex min-h-[75px] items-center gap-3 bg-grafite px-4 pt-2 pb-[11px] sm:px-6 lg:static print:hidden"
    >
      {menu && <div className={cn("contents", sobreGrafite)}>{menu}</div>}
      <Marca nomeOcultoNoCelular={Boolean(posicao)} />
      {posicao && (
        <nav aria-label="Trilha" className="dark -mx-2.5 -my-1 min-w-0 truncate px-2.5 py-5 text-sm text-texto-suave">
          <Link href="/planos" className={estiloLink}>Início</Link>
          {" › "}
          <Link href={`/planos/${planId}/${posicao.etapa.telas[0].slug}`} className={estiloLink}>
            {`Etapa ${posicao.etapa.numero} `}
            <span className="hidden sm:inline">{`· ${posicao.etapa.nome}`}</span>
          </Link>
          {" › "}
          <span aria-current="page">{posicao.tela.nome}</span>
        </nav>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {/* Sem a barra lateral, o tema fica no topo. */}
        {!posicao && (
          <ThemeToggle className="size-11 border-white/50 text-white hover:text-white focus-visible:ring-azul-logo focus-visible:ring-offset-grafite" />
        )}
        <div className={cn("contents", sobreGrafite)}>
          <BotaoSair />
        </div>
      </div>
    </header>
  )
}
