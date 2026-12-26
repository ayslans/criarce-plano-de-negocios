import { ArrowRight, FileText, ListChecks, Wrench, type Icon } from "@phosphor-icons/react"
import Link from "next/link"
import type { ReactNode } from "react"
import { TituloTela } from "@/components/layout/TituloTela"
import { buttonVariants } from "@/components/ui/button"
import { Personagem } from "@/components/ui/personagem"
import { nomesDocumento, type Situacao, type TipoDocumento } from "@/features/documentos/tipos"
import { chamar } from "@/features/jornada/tipos"
import { AvisoTextoNaoSalvo } from "@/features/plano/components/AvisoTextoNaoSalvo"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { formatarDataExtenso, hojeNoCeara } from "@/lib/formatters"

const SOBRE: Record<TipoDocumento, { Icone: Icon; resumo: string }> = {
  plano: { Icone: FileText, resumo: "Mercado, marketing, operação e finanças da startup." },
  requisitos: { Icone: ListChecks, resumo: "Objetivos, requisitos, entregas, limites e tarefas do projeto." },
  levantamento: { Icone: Wrench, resumo: "Abordagens consideradas, dados reunidos e pontos a pesquisar." },
}

type NaOrdem = { tipo: TipoDocumento; situacao: Situacao; prazo: string | null }
export type DocumentoNaTela = NaOrdem & {
  resumo?: string
  /** Nulo enquanto há mais de um plano e nenhum foi escolhido para a jornada. */
  editar: string | null
  ler: string
  podeEnviar: boolean
  /** No lugar do link "Começar", quando começar cria o documento. */
  comecar?: ReactNode
}

function acoes({ tipo, situacao, editar, ler, podeEnviar }: DocumentoNaTela): [string, string | null][] {
  const base = `/documentos/${tipo}`
  const porSituacao: Record<Situacao, [string, string | null][]> = {
    "nao-iniciado": [["Começar", editar]],
    "em-preenchimento": [
      ["Continuar", editar],
      ["Enviar ao mentor", podeEnviar ? `${base}/enviar` : null],
    ],
    "em-avaliacao": [["Abrir", ler]],
    ajustes: [["Ver parecer", `${base}/parecer`]],
    aceito: [["Ver documento", `${base}/parecer`]],
  }
  return porSituacao[situacao]
}

export const prazoPorExtenso = (prazo: string, hoje: string) => `${prazo < hoje ? "O prazo era" : "Ajustes até"} ${formatarDataExtenso(prazo)}`

/** O que fazer primeiro: ajustes, pelo prazo mais próximo; em preenchimento; não iniciado. Nulo com tudo em dia. */
export function ordemDoIvo<T extends NaOrdem>(documentos: T[]): T | null {
  const com = (situacao: Situacao) => documentos.filter((d) => d.situacao === situacao)
  const [urgente] = com("ajustes").sort((a, b) => (a.prazo ?? "").localeCompare(b.prazo ?? ""))
  return urgente ?? com("em-preenchimento").at(0) ?? com("nao-iniciado").at(0) ?? null
}

function fala(nome: string | null, documentos: DocumentoNaTela[]): string {
  const primeiro = ordemDoIvo(documentos)
  if (!primeiro) return "Seus documentos estão em dia. Enquanto isso, você pode rever o mapa da jornada."
  const { tipo, situacao, prazo } = primeiro
  const documento = nomesDocumento[tipo]
  if (situacao === "ajustes" && prazo) {
    const quando = `${prazo < hojeNoCeara() ? "o prazo dos ajustes era" : "os ajustes têm prazo até"} ${formatarDataExtenso(prazo)}`
    return chamar(nome, `o parecer do seu ${documento} chegou. Vale começar por ele, porque ${quando}.`)
  }
  if (situacao === "em-preenchimento") return chamar(nome, `o seu ${documento} está em preenchimento. Vale continuar de onde você parou.`)
  return tipo === "plano" ? "Seu primeiro documento é o Plano de Negócios. Vamos começar?" : chamar(nome, `o próximo é o ${documento}. Vamos começar?`)
}

type Cartao = { Icone: Icon; titulo: string; resumo: string; origem: string; prazo?: string | null; children: ReactNode }

export function CartaoDocumento({ Icone, titulo, resumo, origem, prazo, children }: Cartao) {
  return (
    <article className="flex min-w-0 flex-col items-start gap-2 rounded-card border border-borda bg-superficie p-5">
      <Icone size={20} weight="duotone" aria-hidden className="text-link" />
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="max-w-full text-sm wrap-anywhere text-texto-suave">{resumo}</p>
      <span className="text-sm text-texto-suave">{origem}</span>
      {prazo && <strong className="font-semibold">{prazoPorExtenso(prazo, hojeNoCeara())}</strong>}
      <div className="mt-auto flex min-h-11 w-full flex-wrap items-center justify-between gap-2 pt-2">{children}</div>
    </article>
  )
}

type Props = {
  nome: string | null
  /** Só os que já foram lidos. */
  documentos?: DocumentoNaTela[]
  /** Cartões que não são documentos da startup, como a Lista de Compras. */
  outros?: ReactNode
  children?: ReactNode
}

export function TelaDocumentos({ nome, documentos = [], outros, children }: Props) {
  return (
    <>
      <TituloTela>Meus documentos</TituloTela>
      <AvisoTextoNaoSalvo />
      {documentos.length > 0 && (
        <>
          {/* Sem um deles, a prioridade poderia ser outra. */}
          {documentos.length === Object.keys(SOBRE).length && <Personagem pose="apontando">{fala(nome, documentos)}</Personagem>}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] gap-4">
            {documentos.map((documento) => {
              const { tipo, situacao, prazo, resumo = SOBRE[tipo].resumo, comecar } = documento
              return (
                <CartaoDocumento key={tipo} Icone={SOBRE[tipo].Icone} titulo={nomesDocumento[tipo]} resumo={resumo} origem="Com ajuda da IA" prazo={prazo}>
                  <EtiquetaSituacao situacao={situacao} />
                  <div className="flex flex-wrap gap-2">
                    {situacao === "nao-iniciado" && comecar
                      ? comecar
                      : acoes(documento).map(
                          ([texto, href]) =>
                            href && (
                              <Link key={texto} href={href} aria-label={`${texto}: ${nomesDocumento[tipo]}`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
                                {texto}
                                <ArrowRight size={16} aria-hidden />
                              </Link>
                            ),
                        )}
                  </div>
                </CartaoDocumento>
              )
            })}
            {outros}
          </div>
        </>
      )}
      {children}
    </>
  )
}
