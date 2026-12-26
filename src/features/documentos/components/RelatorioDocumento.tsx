"use client"

import { ArrowLeft, Printer } from "@phosphor-icons/react"
import Link from "next/link"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { Button, buttonVariants } from "@/components/ui/button"
import { faltasDoTexto, SECOES, type TipoDeTexto } from "@/features/documentos/secoes"
import { nomesDocumento } from "@/features/documentos/tipos"
import { CapaRelatorio } from "@/features/plano/components/CapaRelatorio"

type Props = {
  tipo: TipoDeTexto
  /** Nulo se o perfil não pôde ser lido. */
  startup: string | null
  atualizadoEm: string | null
  secoes: Record<string, string>
}

/** Um documento de texto, pronto para impressão. As cores e as páginas ficam em globals.css. */
export function RelatorioDocumento({ tipo, startup, atualizadoEm, secoes }: Props) {
  const faltas = faltasDoTexto(tipo, secoes)
  const nome = nomesDocumento[tipo]
  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={`${CORPO_TELA} max-w-[860px] grid-cols-[minmax(0,1fr)] print:block print:max-w-none print:p-0`}>
        <div className="flex flex-wrap justify-between gap-3 print:hidden">
          <Link href={`/documentos/${tipo}`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
            <ArrowLeft size={16} aria-hidden />
            Voltar ao documento
          </Link>
          <Button className="min-h-11" onClick={() => window.print()}>
            <Printer size={16} aria-hidden />
            Imprimir ou salvar PDF
          </Button>
        </div>
        {faltas.length > 0 && (
          <section aria-labelledby="faltas" className="rounded-card border border-borda bg-superficie p-5 print:hidden">
            <h2 id="faltas" className="text-lg font-semibold">
              Falta preencher
            </h2>
            <ul>
              {faltas.map((falta) => (
                <li key={falta.href}>
                  <Link href={falta.href} className={ESTILO_LINK}>
                    {falta.nome}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {/* O nome da página leva ao rodapé deste documento. */}
        <article className="relatorio flex flex-col gap-8" style={{ page: tipo }}>
          <CapaRelatorio rotulo={nome} nome={startup ?? nome} atualizadoEm={atualizadoEm} Titulo="h1" />
          {SECOES[tipo].map(({ campo, titulo }, i) => (
            <section key={campo} aria-labelledby={`secao-${campo}`} className="relatorio-secao flex flex-col gap-2">
              <h2 id={`secao-${campo}`} className="font-heading text-xl font-bold text-texto">
                {i + 1}. {titulo}
              </h2>
              {secoes[campo]?.trim() ? (
                <p className="whitespace-pre-line wrap-anywhere text-texto">{secoes[campo]}</p>
              ) : (
                <p className="text-texto-suave">Não preenchido</p>
              )}
            </section>
          ))}
        </article>
      </main>
    </>
  )
}
