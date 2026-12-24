import Image from "next/image"
import { caminhoPublico } from "@/lib/caminho-publico"
import { EntrarComEmail } from "@/features/entrada/components/EntrarComEmail"
import { EntrarComGoogle } from "@/features/entrada/components/EntrarComGoogle"
import { VitrinePortfolio } from "@/features/entrada/components/VitrinePortfolio"
import type { StartupPortfolio } from "@/features/entrada/startups-portfolio"
import { modoDemo } from "@/features/plano/cliente-planos"
import { cn } from "@/lib/utils"
import { UsuariosTeste } from "@/features/prototipo/components/UsuariosTeste"

/**
 * T0.01 no estilo do portfólio criarce.info: fundo preto fixo, independente do tema do app.
 * Mobile em coluna única; desktop em duas colunas. Nos dois, a vitrine do portfólio corre em fluxo horizontal.
 */
export function TelaEntrada({ startups, erro, comEmail }: { startups?: readonly StartupPortfolio[]; erro?: string; comEmail?: boolean }) {
  return (
    <div className="dark flex min-h-dvh flex-col bg-black text-white">
      <header className="flex items-center justify-end gap-3 px-6 pt-6 lg:px-12">
        <span className="text-sm font-bold">{modoDemo ? "Jornada Hard" : "Plano de Negócios"}</span>
        <Image src={caminhoPublico("/logo-criarce.webp")} alt="CriarCE" width={56} height={56} className="h-12 w-auto lg:h-14" priority />
      </header>

      {/* Desktop: as duas colunas dividem a mesma altura (a do login, que encolhe em telas baixas) e ficam centradas. */}
      <main className="grid flex-1 gap-10 px-6 py-8 lg:grid-cols-[minmax(0,30rem)_1fr] lg:content-center lg:gap-16 lg:px-12 lg:py-[clamp(1rem,4dvh,2.5rem)]">
        <section aria-labelledby="entrada-titulo" className="flex flex-col justify-center gap-8 lg:gap-[clamp(1rem,3.5dvh,2rem)]">
          <h1
            id="entrada-titulo"
            className="entrar-cascata text-4xl leading-[1.05] font-extrabold uppercase sm:text-5xl lg:text-[clamp(2.25rem,6.5dvh,3rem)]"
            style={{ animationDelay: "0ms" }}
          >
            Seu plano que impulsiona o <span className="text-verde-ceara">Ceará</span>
          </h1>
          {modoDemo ? (
            <div className="entrar-cascata" style={{ animationDelay: "80ms" }}>
              <UsuariosTeste />
            </div>
          ) : (
            <>
              <p className="entrar-cascata max-w-md text-base text-white/75" style={{ animationDelay: "80ms" }}>
                Acesse o plano de negócios da sua startup e acompanhe cada etapa com a equipe do CriarCE.
              </p>
              <div className="entrar-cascata rounded-2xl border border-white/15 bg-white/5 p-6" style={{ animationDelay: "160ms" }}>
                <EntrarComGoogle erro={erro} />
                {comEmail && (
                  <>
                    <p className="my-4 text-center text-sm text-white/60">ou</p>
                    <EntrarComEmail />
                  </>
                )}
              </div>
            </>
          )}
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
