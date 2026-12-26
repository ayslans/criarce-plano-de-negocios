"use client"

import { ArrowRight, Sparkle } from "@phosphor-icons/react"
import Link from "next/link"
import { useRef, useState } from "react"
import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import { Button, buttonVariants } from "@/components/ui/button"
import { CAMPO_TEXTO, TelaPreenchimento } from "@/features/documentos/components/TelaPreenchimento"
import type { SecaoDocumento, TipoDeTexto } from "@/features/documentos/secoes"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { responder, useGravacao } from "@/features/prototipo/store"
import { editavel } from "@/features/prototipo/tipos"

type Props = { secao: SecaoDocumento; temTexto: boolean; aplicar: (valor: string) => void }

function SugestaoDeExemplo({ secao: { titulo, exemploIa }, temTexto, aplicar }: Props) {
  const [sugestao, setSugestao] = useState<string | null>(null)
  const botao = useRef<HTMLButtonElement>(null)

  function fechar() {
    setSugestao(null)
    botao.current?.focus()
  }

  return (
    <>
      <Button ref={botao} variant="outline" className="min-h-11" aria-label={`Sugerir com IA: ${titulo}`} onClick={() => setSugestao(exemploIa)}>
        <Sparkle size={16} aria-hidden />
        Sugerir com IA
      </Button>
      {sugestao !== null && (
        <div className="flex basis-full flex-col gap-2 rounded-lg border border-link bg-fundo p-3">
          <strong className="text-sm">Exemplo de sugestão da IA</strong>
          <p className="text-sm text-texto-suave">Texto fictício. Revise e complete os trechos entre [colchetes].{temTexto && " Ao aplicar, o texto atual é substituído."}</p>
          <textarea autoFocus aria-label={`Sugestão para ${titulo}`} value={sugestao} onChange={(e) => setSugestao(e.target.value)} className={CAMPO_TEXTO} />
          <div className="flex flex-wrap gap-3">
            <Button
              className="min-h-11"
              disabled={!sugestao.trim()}
              onClick={() => {
                aplicar(sugestao.trim())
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
    </>
  )
}

export function PreenchimentoDoPrototipo({ tipo }: { tipo: TipoDeTexto }) {
  const { id, jornada } = useStartupAtual()
  const { situacao, respostas, pareceres } = jornada.documentos[tipo]
  const { falhou } = useGravacao()
  const mudar = (campo: string, valor: string) => responder(id, tipo, campo, valor)

  return (
    <TelaPreenchimento
      tipo={tipo}
      situacao={situacao}
      prazo={pareceres.at(-1)?.prazo ?? null}
      valores={respostas}
      mudar={mudar}
      salvamento={!falhou && "As respostas são salvas neste navegador enquanto você escreve."}
      // Com ajustes pedidos, o link fica na faixa da situação.
      avisos={
        pareceres.length > 0 &&
        situacao !== "ajustes" && (
          <Link href={`/documentos/${tipo}/parecer`} className={ESTILO_LINK}>
            Ver parecer
          </Link>
        )
      }
      sugerir={(secao) => <SugestaoDeExemplo secao={secao} temTexto={Boolean(respostas[secao.campo]?.trim())} aplicar={(valor) => mudar(secao.campo, valor)} />}
      acoes={
        editavel(situacao) && (
          <Link href={`/documentos/${tipo}/enviar`} className={buttonVariants({ className: "min-h-11" })}>
            Enviar ao mentor
            <ArrowRight size={16} aria-hidden />
          </Link>
        )
      }
    />
  )
}
