import Image from "next/image"
import { ThemeToggle } from "@/components/layout/ThemeToggle"
import { CarrosselPortfolio } from "@/features/entrada/components/CarrosselPortfolio"
import { FormularioEntrada } from "@/features/entrada/components/FormularioEntrada"

/** T0.01: entrada com marca no canto superior direito e o lema no inferior esquerdo. */
export function TelaEntrada() {
  return (
    <div className="flex min-h-screen flex-col bg-fundo">
      <header className="flex items-center gap-4 px-6 py-4">
        <ThemeToggle />
        <div className="ml-auto flex items-center gap-2">
          <span className="font-heading text-sm font-bold">Plano de Negócios</span>
          <Image src="/logo-criarce.webp" alt="CriarCE" width={40} height={40} className="h-10 w-auto" priority />
        </div>
      </header>

      <main className="grid flex-1 gap-8 px-6 pb-6 lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-12 lg:px-12">
        <section aria-labelledby="entrada-titulo" className="flex flex-col justify-center gap-6">
          <div>
            <h1 id="entrada-titulo" className="titulo-destaque text-3xl text-texto">
              Entrar
            </h1>
            <p className="mt-2 text-texto-suave">
              Acesse o plano de negócios da sua startup e acompanhe cada etapa com a equipe do CriarCE.
            </p>
          </div>
          <div className="rounded-xl border border-borda bg-superficie p-6">
            <FormularioEntrada />
          </div>
        </section>

        <aside className="hidden h-[34rem] rounded-xl border border-borda bg-superficie p-4 lg:block">
          <CarrosselPortfolio />
        </aside>
      </main>

      <footer className="flex items-end gap-4 border-t border-borda px-6 py-4">
        <p className="titulo-destaque max-w-[60%] text-sm leading-tight">
          SEU PLANO QUE <span className="text-verde-texto">IMPULSIONA</span> O CEARÁ
        </p>
        <p className="ml-auto text-right text-xs text-texto-suave">Governo do Ceará · Secitece</p>
      </footer>
    </div>
  )
}
