import Image from "next/image"
import type { ReactNode } from "react"
import { VitrinePortfolio } from "@/features/entrada/components/VitrinePortfolio"
import type { StartupPortfolio } from "@/features/entrada/startups-portfolio"
import { modoDemo } from "@/features/plano/cliente-planos"
import { caminhoPublico } from "@/lib/caminho-publico"
import { cn } from "@/lib/utils"

/**
 * Fundo, marca, portfólio e assinatura das telas de entrada, no estilo do portfólio criarce.info: preto fixo, independente do tema do app.
 * Mobile em coluna única; desktop em duas colunas. Nos dois, a vitrine do portfólio corre em fluxo horizontal.
 * O conteúdo traz o título, com o id "entrada-titulo".
 */
export function MolduraEntrada({ startups, children }: { startups?: readonly StartupPortfolio[]; children: ReactNode }) {
  return (
    <div className="dark flex min-h-dvh flex-col bg-black text-white">
      <header className="flex items-center justify-end gap-3 px-6 pt-6 lg:px-12">
        <span className="text-sm font-bold">Jornada Hard</span>
        <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={56} height={56} className="h-12 w-auto lg:h-14" priority />
      </header>

      {/* Desktop: as duas colunas dividem a mesma altura (a do login, que encolhe em telas baixas) e ficam centradas. */}
      <main className="grid flex-1 gap-10 px-6 py-8 lg:grid-cols-[minmax(0,30rem)_1fr] lg:content-center lg:gap-16 lg:px-12 lg:py-[clamp(1rem,4dvh,2.5rem)]">
        {/* A vitrine não tem altura própria: a mínima vale quando o conteúdo é curto, como nos avisos do convite. */}
        <section aria-labelledby="entrada-titulo" className="flex flex-col justify-center gap-8 lg:min-h-[28rem] lg:gap-[clamp(1rem,3.5dvh,2rem)]">
          {children}
        </section>

        <aside className={cn("entrar-cascata vitrine-coluna min-w-0", modoDemo && "lg:h-[36rem] lg:self-start")} style={{ animationDelay: "240ms" }}>
          <VitrinePortfolio startups={startups} />
        </aside>
      </main>

      <footer className="flex flex-wrap items-center gap-4 border-t border-white/10 px-6 py-5 lg:px-12">
        <Image src={caminhoPublico("/portfolio/gov-ceara.webp")} alt="Governo do Estado do Ceará, Secitece" width={180} height={77} className="h-10 w-auto" />
        <p className="ml-auto text-xs text-white/60">Secretaria da Ciência, Tecnologia e Educação Superior</p>
      </footer>
    </div>
  )
}
