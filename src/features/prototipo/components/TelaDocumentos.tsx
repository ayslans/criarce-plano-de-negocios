"use client"

import { ArrowRight, FileText, ListChecks, ShoppingCart, Wrench, type Icon } from "@phosphor-icons/react"
import Link from "next/link"
import type { ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { buttonVariants } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { Personagem } from "@/components/ui/personagem"
import { primeiroNome } from "@/features/jornada/tipos"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { editavel, nomesDocumento, planoDaStartup, type Jornada, type Situacao, type StartupId, type TipoDocumento } from "@/features/prototipo/tipos"
import { formatarDataExtenso } from "@/lib/formatters"

const DOCUMENTOS: readonly { tipo: TipoDocumento; Icone: Icon; resumo: string }[] = [
  { tipo: "plano", Icone: FileText, resumo: "Mercado, marketing, operação e finanças da startup." },
  { tipo: "requisitos", Icone: ListChecks, resumo: "Objetivos, requisitos, entregas, limites e tarefas do projeto." },
  { tipo: "levantamento", Icone: Wrench, resumo: "Abordagens consideradas, dados reunidos e pontos a pesquisar." },
]

const ACOES: Record<Situacao, string> = {
  "nao-iniciado": "Começar",
  "em-preenchimento": "Continuar",
  "em-avaliacao": "Abrir",
  ajustes: "Ver parecer",
  aceito: "Ver documento",
}

function destino(id: StartupId, tipo: TipoDocumento, situacao: Situacao): string {
  if (situacao === "ajustes" || situacao === "aceito") return `/documentos/${tipo}/parecer`
  if (tipo !== "plano") return `/documentos/${tipo}`
  return `/planos/${planoDaStartup[id]}/${editavel(situacao) ? "capa" : "relatorio"}`
}

/** Prioridade: ajustes (o prazo mais próximo), em preenchimento, não iniciado. */
function fala(nome: string, documentos: Jornada["documentos"]): string {
  const prazo = (tipo: TipoDocumento) => documentos[tipo].pareceres.at(-1)?.prazo ?? ""
  const com = (situacao: Situacao) => DOCUMENTOS.map((d) => d.tipo).filter((tipo) => documentos[tipo].situacao === situacao)

  const [urgente] = com("ajustes").sort((a, b) => prazo(a).localeCompare(prazo(b)))
  if (urgente)
    return `${nome}, o parecer do seu ${nomesDocumento[urgente]} chegou. Vale começar por ele, porque os ajustes têm prazo até ${formatarDataExtenso(prazo(urgente))}.`
  const [aberto] = com("em-preenchimento")
  if (aberto) return `${nome}, o seu ${nomesDocumento[aberto]} está em preenchimento. Vale continuar de onde você parou.`
  const [novo] = com("nao-iniciado")
  if (novo === "plano") return "Seu primeiro documento é o Plano de Negócios. Vamos começar?"
  if (novo) return `${nome}, o próximo é o ${nomesDocumento[novo]}. Vamos começar?`
  return "Seus documentos estão em dia. Enquanto a mentoria avalia, você pode rever o mapa da jornada."
}

function Cartao({ Icone, titulo, resumo, origem, children }: { Icone: Icon; titulo: string; resumo: string; origem: string; children: ReactNode }) {
  return (
    <article className="flex flex-col items-start gap-2 rounded-card border border-borda bg-superficie p-5">
      <Icone size={20} weight="duotone" aria-hidden className="text-link" />
      <h2 className="text-lg font-semibold">{titulo}</h2>
      <p className="text-sm text-texto-suave">{resumo}</p>
      <span className="text-sm text-texto-suave">{origem}</span>
      <div className="mt-auto flex min-h-11 w-full flex-wrap items-center justify-between gap-2 pt-2">{children}</div>
    </article>
  )
}

export function TelaDocumentos() {
  const { id, jornada } = useStartupAtual()
  // Quem vem direto das boas-vindas ainda não tem perfil.
  const nome = primeiroNome(jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome)

  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={CORPO_TELA}>
        <TituloTela>Meus documentos</TituloTela>
        <Personagem pose="apontando">{fala(nome, jornada.documentos)}</Personagem>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] gap-4">
          {DOCUMENTOS.map(({ tipo, Icone, resumo }) => {
            const { situacao } = jornada.documentos[tipo]
            return (
              <Cartao key={tipo} Icone={Icone} titulo={nomesDocumento[tipo]} resumo={resumo} origem="Com ajuda da IA">
                <EtiquetaSituacao situacao={situacao} />
                <Link
                  href={destino(id, tipo, situacao)}
                  aria-label={`${ACOES[situacao]}: ${nomesDocumento[tipo]}`}
                  className={buttonVariants({ variant: "outline", className: "min-h-11" })}
                >
                  {ACOES[situacao]}
                  <ArrowRight size={16} aria-hidden />
                </Link>
              </Cartao>
            )
          })}
          <Cartao Icone={ShoppingCart} titulo="Lista de Compras" resumo="Componentes que a startup precisa adquirir para o protótipo." origem="Enviada pelo mentor">
            <Etiqueta>Aguardando o mentor</Etiqueta>
          </Cartao>
        </div>
      </main>
    </>
  )
}
