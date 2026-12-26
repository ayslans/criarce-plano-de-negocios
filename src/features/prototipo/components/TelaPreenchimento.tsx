"use client"

import { ArrowLeft, ArrowRight, Sparkle } from "@phosphor-icons/react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { BarraJornada, CORPO_TELA, ESTILO_LINK } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { estiloLeitura } from "@/components/shared/CampoFormulario"
import { Button, buttonVariants } from "@/components/ui/button"
import { Personagem } from "@/components/ui/personagem"
import { FaixaSituacao } from "@/features/documentos/components/FaixaSituacao"
import { EtiquetaSituacao } from "@/features/prototipo/components/EtiquetaSituacao"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { SECOES, type SecaoDocumento } from "@/features/prototipo/secoes-documentos"
import { responder, useGravacao } from "@/features/prototipo/store"
import { editavel, nomesDocumento } from "@/features/prototipo/tipos"
import { cn } from "@/lib/utils"

export const CAMPO_TEXTO = cn(
  "field-sizing-content min-h-28 w-full rounded-lg border border-borda bg-superficie-elevada px-3 py-2 text-base text-texto aria-invalid:border-negativo",
  estiloLeitura,
)

type Props = { secao: SecaoDocumento; valor: string; dica: boolean; travado: boolean; mudar: (valor: string) => void }

function Secao({ secao: { campo, titulo, ajuda, exemploIa }, valor, dica, travado, mudar }: Props) {
  const [sugestao, setSugestao] = useState<string | null>(null)
  const botao = useRef<HTMLButtonElement>(null)

  function fechar() {
    setSugestao(null)
    botao.current?.focus()
  }

  return (
    <section id={campo} className="flex scroll-mt-4 flex-col gap-3 rounded-card border border-borda bg-superficie p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${campo}-titulo`} className="text-lg font-semibold">
          {titulo}
        </h2>
        {!travado && (
          <Button ref={botao} variant="outline" className="min-h-11" aria-label={`Sugerir com IA: ${titulo}`} onClick={() => setSugestao(exemploIa)}>
            <Sparkle size={16} aria-hidden />
            Sugerir com IA
          </Button>
        )}
      </div>
      <p id={`${campo}-ajuda`} className="text-sm text-texto-suave">
        {ajuda}
      </p>
      <textarea
        aria-labelledby={`${campo}-titulo`}
        aria-describedby={`${campo}-ajuda`}
        readOnly={travado}
        value={valor}
        onChange={(e) => mudar(e.target.value)}
        className={CAMPO_TEXTO}
      />
      {sugestao !== null && !travado && (
        <div className="flex flex-col gap-2 rounded-lg border border-link bg-fundo p-3">
          <strong className="text-sm">Exemplo de sugestão da IA</strong>
          <p className="text-sm text-texto-suave">Texto fictício. Revise e complete os trechos entre [colchetes].{valor.trim() && " Ao aplicar, o texto atual é substituído."}</p>
          <textarea autoFocus aria-label={`Sugestão para ${titulo}`} value={sugestao} onChange={(e) => setSugestao(e.target.value)} className={CAMPO_TEXTO} />
          <div className="flex flex-wrap gap-3">
            <Button
              className="min-h-11"
              disabled={!sugestao.trim()}
              onClick={() => {
                mudar(sugestao.trim())
                fechar()
              }}
            >
              Aplicar
            </Button>
            <Button variant="outline" className="min-h-11" onClick={fechar}>
              Descartar
            </Button>
          </div>
        </div>
      )}
      {/* No fim da seção: quando o Ivo muda de lugar, o campo em que a pessoa escreve não se desloca. */}
      {dica && (
        <Personagem pose="pensando" tamanho="mini">
          Ficou em dúvida? Se preferir, peça uma sugestão da IA e revise antes de aplicar.
        </Personagem>
      )}
    </section>
  )
}

export function TelaPreenchimento({ tipo }: { tipo: "requisitos" | "levantamento" }) {
  const { id, jornada } = useStartupAtual()
  const { situacao, respostas, pareceres } = jornada.documentos[tipo]
  const travado = !editavel(situacao)
  const { falhou } = useGravacao()
  const primeiraVazia = SECOES[tipo].find(({ campo }) => !respostas[campo]?.trim())?.campo

  // Endereço aberto direto: a seção do link só existe depois da guarda.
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
          {pareceres.length > 0 && (
            <Link href={`/documentos/${tipo}/parecer`} className={ESTILO_LINK}>
              Ver parecer
            </Link>
          )}
          {!travado && !falhou && <p className="text-sm text-texto-suave">As respostas são salvas neste navegador enquanto você escreve.</p>}
        </div>
        {travado && <FaixaSituacao situacao={situacao} prazo={null} />}
        {SECOES[tipo].map((secao) => (
          <Secao
            key={secao.campo}
            secao={secao}
            valor={respostas[secao.campo] ?? ""}
            dica={!travado && secao.campo === primeiraVazia}
            travado={travado}
            mudar={(valor) => responder(id, tipo, secao.campo, valor)}
          />
        ))}
        <div className="flex flex-wrap justify-between gap-3">
          <Link href="/planos" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
            <ArrowLeft size={16} aria-hidden />
            Voltar
          </Link>
          {!travado && (
            <Link href={`/documentos/${tipo}/enviar`} className={buttonVariants({ className: "min-h-11" })}>
              Enviar ao mentor
              <ArrowRight size={16} aria-hidden />
            </Link>
          )}
        </div>
      </main>
    </>
  )
}
