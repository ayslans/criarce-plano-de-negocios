"use client"

import { ArrowLeft, ArrowRight } from "@phosphor-icons/react"
import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { BotaoOrientacao } from "@/components/shared/BotaoOrientacao"
import { estiloLeitura } from "@/components/shared/CampoFormulario"
import { DicaDoIvo } from "@/components/shared/DicaDoIvo"
import { useSemDeslocar } from "@/components/shared/useSemDeslocar"
import { buttonVariants } from "@/components/ui/button"
import { FaixaSituacao } from "@/features/documentos/components/FaixaSituacao"
import { SECOES, type SecaoDocumento, type TipoDeTexto } from "@/features/documentos/secoes"
import { editavel, nomesDocumento, type Situacao } from "@/features/documentos/tipos"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { cn } from "@/lib/utils"

export const CAMPO_TEXTO = cn(
  "field-sizing-content min-h-28 w-full rounded-lg border border-borda bg-superficie-elevada px-3 py-2 text-base text-texto aria-invalid:border-negativo",
  estiloLeitura,
)

type Props = {
  tipo: TipoDeTexto
  situacao: Situacao
  prazo: string | null
  valores: Record<string, string>
  mudar: (campo: string, valor: string) => void
  aoSair?: (campo: string) => void
  salvamento: ReactNode
  avisos?: ReactNode
  /** O que impede salvar cada seção, junto do campo. */
  erros?: Record<string, ReactNode>
  /** Seções que mostram outro texto até a pessoa escolher. */
  soLeitura?: readonly string[]
  /** Ausente sem a IA. */
  sugerir?: (secao: SecaoDocumento) => ReactNode
}

/** As seções do Documento de Requisitos ou do Levantamento Técnico, com um texto em cada uma. */
export function TelaPreenchimento({ tipo, situacao, prazo, valores, mudar, aoSair, salvamento, avisos, erros = {}, soLeitura = [], sugerir }: Props) {
  const travado = !editavel(situacao)
  const vazia = SECOES[tipo].find(({ campo }) => !valores[campo]?.trim())?.campo
  // Enquanto alguém escreve, a dica não muda de lugar.
  const [fixa, setFixa] = useState<{ campo?: string } | null>(null)
  const comDica = useSemDeslocar(fixa ? fixa.campo : vazia)

  // Endereço aberto direto: a seção do link só existe depois da guarda e da leitura.
  useEffect(() => {
    const secao = document.getElementById(window.location.hash.slice(1))
    secao?.scrollIntoView?.()
    secao?.querySelector("textarea")?.focus({ preventScroll: true })
  }, [])

  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={`${CORPO_TELA} max-w-[860px]`}>
        <div className="flex flex-col items-start gap-2">
          <TituloTela>{nomesDocumento[tipo]}</TituloTela>
          <EtiquetaSituacao situacao={situacao} />
        </div>
        <FaixaSituacao tipo={tipo} situacao={situacao} prazo={prazo} />
        {!travado && (
          // Fixo no topo: a pessoa vê se o texto foi salvo em qualquer seção.
          <div data-barra-fixa="topo" className="sticky top-0 z-10 -my-2 bg-fundo py-2 text-sm text-texto-suave print:hidden">
            {salvamento}
          </div>
        )}
        {avisos}
        {SECOES[tipo].map((secao) => {
          const { campo, titulo, orientacao } = secao
          const erro = !travado && erros[campo]
          return (
            <section key={campo} id={campo} aria-labelledby={`${campo}-titulo`} className="flex scroll-mt-16 flex-col gap-3 rounded-card border border-borda bg-superficie p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <h2 id={`${campo}-titulo`} className="text-lg font-semibold">
                    {titulo}
                  </h2>
                  <BotaoOrientacao titulo={titulo} orientacao={orientacao} />
                </div>
                {!travado && sugerir?.(secao)}
              </div>
              <p id={`${campo}-ajuda`} className="text-sm text-texto-suave">
                {orientacao.finalidade}
              </p>
              <textarea
                aria-label={titulo}
                aria-describedby={cn(`${campo}-ajuda`, erro && `${campo}-erro`)}
                aria-invalid={Boolean(erro)}
                readOnly={travado || soLeitura.includes(campo)}
                value={valores[campo] ?? ""}
                onChange={(e) => mudar(campo, e.target.value)}
                onFocus={() => setFixa({ campo: vazia })}
                onBlur={() => {
                  setFixa(null)
                  aoSair?.(campo)
                }}
                className={CAMPO_TEXTO}
              />
              {erro && (
                <div id={`${campo}-erro`} className="text-sm text-negativo">
                  {erro}
                </div>
              )}
              {/* No fim da seção: quando o Ivo muda de lugar, o campo em que a pessoa escreve não se desloca. */}
              {!travado && campo === comDica && <DicaDoIvo finalidade={orientacao.finalidade} comIa={Boolean(sugerir)} />}
            </section>
          )
        })}
        <div className="flex flex-wrap justify-between gap-3">
          <Link href="/planos" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
            <ArrowLeft size={16} aria-hidden />
            Voltar
          </Link>
          <div className="flex flex-wrap gap-3">
            {situacao !== "nao-iniciado" && (
              <Link href={`/documentos/${tipo}/relatorio`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
                Gerar PDF
              </Link>
            )}
            {!travado && (
              <Link href={`/documentos/${tipo}/enviar`} className={buttonVariants({ className: "min-h-11" })}>
                Enviar ao mentor
                <ArrowRight size={16} aria-hidden />
              </Link>
            )}
          </div>
        </div>
      </main>
    </>
  )
}
