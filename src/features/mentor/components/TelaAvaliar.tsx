"use client"

import { ArrowLeft } from "@phosphor-icons/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState, type ReactNode } from "react"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { Button } from "@/components/ui/button"
import { Historico } from "@/features/documentos/components/CartaoParecer"
import { nomesDocumento, type TipoDocumento } from "@/features/documentos/tipos"
import { antesDoEnvio } from "@/features/mentor/avaliacoes"
import type { DocumentoDoMentor } from "@/features/mentor/cliente-mentor"
import { FormularioAvaliacao, type Avaliado } from "@/features/mentor/components/FormularioAvaliacao"
import { useAviso } from "@/features/mentor/components/TelaAvaliacoes"
import { guardarRascunho, lerRascunho } from "@/features/mentor/rascunhos"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { cn } from "@/lib/utils"

type Props = {
  /** Da rota: o nome da startup pode se repetir. */
  startup: string
  tipo: TipoDocumento
  documento: Pick<DocumentoDoMentor, "startup" | "situacao" | "pareceres">
  registrar(avaliado: Avaliado): Promise<void>
  /** O que a startup enviou, só para leitura. Vazio durante os ajustes. */
  children: ReactNode
}

export const VoltarAAvaliacoes = () => (
  <Link href="/mentor" className={`${ESTILO_LINK} gap-2`}>
    <ArrowLeft size={16} aria-hidden />
    Avaliações
  </Link>
)

export function TelaAvaliar({ startup, tipo, documento: { startup: nome, situacao, pareceres }, registrar, children }: Props) {
  const router = useRouter()
  const chave = `${startup}/${tipo}`
  // Indefinido até a primeira ação: ao abrir a tela, o foco é do título. Com texto por enviar, o formulário já vem aberto.
  const [aberto, setAberto] = useState<boolean | undefined>(() => (lerRascunho(chave) ? true : undefined))
  const avaliando = situacao === "em-avaliacao"
  const enviado = !antesDoEnvio(situacao)
  // A confirmação anterior vale até a próxima avaliação ser aberta.
  useEffect(() => useAviso.setState({ texto: "" }), [])

  async function enviar(avaliado: Avaliado) {
    // Se a situação mudar com a recusa, o formulário continua na tela, com o que foi digitado.
    setAberto(true)
    await registrar(avaliado)
    useAviso.setState({ texto: `Parecer enviado: ${nomesDocumento[tipo]}.` })
    router.push("/mentor")
  }

  function cancelar() {
    guardarRascunho(chave)
    setAberto(false)
  }

  return (
    <>
      <BarraJornada variante="mentor" atual="avaliacoes" />
      {/* minmax(0): as tabelas do relatório rolam por dentro, sem alargar a página. */}
      <main className={`${CORPO_TELA} grid-cols-[minmax(0,1fr)]`}>
        <div className="flex flex-col items-start gap-2 print:hidden">
          <VoltarAAvaliacoes />
          <TituloTela>{nomesDocumento[tipo]}</TituloTela>
          <p className="max-w-full wrap-anywhere text-texto-suave">{nome}</p>
          {enviado && <EtiquetaSituacao situacao={situacao} />}
          {avaliando && (
            <a href="#avaliar" className={`${ESTILO_LINK} lg:hidden`}>
              Ir para a avaliação
            </a>
          )}
        </div>
        {!enviado && <p>Este documento ainda não foi enviado para avaliação.</p>}
        {/* O parecer fica ao lado de um documento longo. Sem nada a avaliar, o histórico vem antes do conteúdo. */}
        <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", avaliando && "lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start print:block")}>
          {avaliando && children}
          <div className={cn("flex flex-col gap-6 print:hidden", avaliando && "lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto")}>
            {enviado &&
              (avaliando || aberto ? (
                <FormularioAvaliacao chave={chave} tipo={tipo} situacao={situacao} ultimo={pareceres.at(0)} registrar={enviar} cancelar={cancelar} />
              ) : (
                <Button variant="outline" className="min-h-11 self-start" autoFocus={aberto === false} onClick={() => setAberto(true)}>
                  {situacao === "aceito" ? "Reabrir documento" : "Corrigir parecer"}
                </Button>
              ))}
            {pareceres.length > 0 && (
              <Historico titulo="Histórico de pareceres" pareceres={pareceres}>
                {situacao === "ajustes" && <p className="text-sm text-texto-suave">O conteúdo volta a aparecer quando a startup enviar o documento de novo.</p>}
              </Historico>
            )}
          </div>
          {/* Fora da avaliação e do aceite, a startup está editando: o mentor vê só os pareceres. */}
          {situacao === "aceito" && children}
        </div>
      </main>
    </>
  )
}
