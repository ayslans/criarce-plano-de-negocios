"use client"

import { Popover } from "@base-ui/react/popover"
import { Info, X } from "@phosphor-icons/react"
import { useEffect, useRef, useState } from "react"
import { modoDemo } from "@/features/plano/cliente-planos"

export type ItemOrientacao = { campo: string; como: string; exemplo?: string }
export type Orientacao = { finalidade: string; itens: readonly ItemOrientacao[]; leitura?: true }

type Margens = { top: number; bottom: number; left: number; right: number }
type Lado = "top" | "bottom"

// No protótipo, o (i) não é <button>: o <fieldset disabled> do documento travado o desligaria, e ele é leitura.
const leitura = modoDemo ? { nativeButton: false, render: <span /> } : {}

const RESPIRO = 12
const ALTURA_CONFORTAVEL = 320
const ESPACO_MINIMO = 140

/** Margens que descontam o cabeçalho e o rodapé quando estão fixos na tela (abaixo de 1024 px). */
function margensSeguras(): Margens {
  const fixa = (seletor: string) => {
    const el = document.querySelector(seletor)
    return el && getComputedStyle(el).position === "sticky" ? el.getBoundingClientRect() : null
  }
  const topo = fixa('[data-barra-fixa="topo"]')
  const base = fixa('[data-barra-fixa="base"]')
  const top = Math.max(topo?.bottom ?? 0, 0) + RESPIRO
  const bottom = Math.max(base ? innerHeight - base.top : 0, 0) + RESPIRO
  return { top, bottom, left: 16, right: 16 }
}

/** O lado é escolhido uma vez por abertura: rolar a página não inverte o painel entre cima e baixo. */
function escolherLado(gatilho: DOMRect, m: Margens): Lado {
  const abaixo = innerHeight - m.bottom - gatilho.bottom
  const acima = gatilho.top - m.top
  return abaixo >= ALTURA_CONFORTAVEL || abaixo >= acima ? "bottom" : "top"
}

/** Dica do cabeçalho da etapa; o texto se adapta a telas sem mouse (toque). */
export function DicaOrientacao() {
  return (
    <p className="mt-1 flex items-start gap-1.5 text-sm text-texto-suave print:hidden">
      <Info size={18} weight="bold" className="mt-px shrink-0" aria-hidden />
      <span className="[@media(hover:none)]:hidden">Passe o mouse sobre os ícones (i) ao lado de cada seção para ver orientações e exemplos de preenchimento.</span>
      <span className="hidden [@media(hover:none)]:inline">Toque nos ícones (i) ao lado de cada seção para ver orientações e exemplos de preenchimento.</span>
    </p>
  )
}

/** Botão (i) que abre o painel de orientação da seção; fica fora do h2 para não mudar o nome do título. */
export function BotaoOrientacao({ titulo, orientacao }: { titulo: string; orientacao: Orientacao }) {
  const rotulo = `${orientacao.leitura ? "Como ler" : "Como preencher"}: ${titulo}`
  const gatilho = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)
  const [lado, setLado] = useState<Lado>("bottom")
  const [margens, setMargens] = useState<Margens>({ top: 16, bottom: 16, left: 16, right: 16 })

  const mudarAbertura = (abrir: boolean) => {
    if (abrir && gatilho.current) {
      const m = margensSeguras()
      setMargens(m)
      setLado(escolherLado(gatilho.current.getBoundingClientRect(), m))
    }
    setAberto(abrir)
  }

  // Quando o (i) se aproxima das barras e falta espaço para ler, o painel fecha com fade em vez de saltar sobre elas.
  useEffect(() => {
    if (!aberto) return
    const aoRolar = () => {
      const r = gatilho.current?.getBoundingClientRect()
      if (!r) return
      const espaco = lado === "top" ? r.top - margens.top : innerHeight - margens.bottom - r.bottom
      if (espaco < ESPACO_MINIMO) setAberto(false)
    }
    addEventListener("scroll", aoRolar, { capture: true, passive: true })
    return () => removeEventListener("scroll", aoRolar, { capture: true })
  }, [aberto, margens, lado])

  return (
    <Popover.Root open={aberto} onOpenChange={mudarAbertura}>
      <Popover.Trigger
        ref={gatilho}
        {...leitura}
        openOnHover
        delay={150}
        closeDelay={200}
        aria-label={rotulo}
        className="-my-2 inline-flex size-11 shrink-0 cursor-help items-center justify-center rounded-full text-texto-suave transition-colors duration-150 ease-padrao outline-none hover:bg-texto/10 hover:text-texto focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-fundo data-[popup-open]:bg-texto/10 data-[popup-open]:text-texto print:hidden"
      >
        <Info size={22} weight="bold" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side={lado}
          align="start"
          sideOffset={10}
          collisionPadding={margens}
          collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
          arrowPadding={16}
          className="z-50 print:hidden"
        >
          <Popover.Popup className="esmaecer-suave flex max-h-[min(32rem,var(--available-height))] w-[min(24rem,calc(100vw-2rem))] origin-[var(--transform-origin)] flex-col rounded-[var(--raio-card)] border border-borda bg-superficie-elevada shadow-xl transition-[opacity,scale,translate] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none data-[ending-style]:opacity-0 data-[ending-style]:duration-150 data-[ending-style]:ease-in data-[starting-style]:opacity-0 motion-safe:data-[ending-style]:scale-[.96] motion-safe:data-[starting-style]:scale-[.96] motion-safe:data-[side=bottom]:data-[starting-style]:-translate-y-1.5 motion-safe:data-[side=top]:data-[starting-style]:translate-y-1.5">
            <Popover.Arrow className="size-3 rotate-45 border-borda bg-superficie-elevada data-[side=bottom]:-top-1.5 data-[side=bottom]:border-t data-[side=bottom]:border-l data-[side=top]:-bottom-1.5 data-[side=top]:border-r data-[side=top]:border-b" />
            <div className="flex items-center justify-between gap-3 border-b border-borda px-4 py-3">
              <Popover.Title className="min-w-0 font-heading text-base font-semibold text-texto">{titulo}</Popover.Title>
              <Popover.Close
                aria-label="Fechar"
                className="relative inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-acao/10 text-acao transition-colors duration-150 ease-padrao outline-none after:absolute after:-inset-2 hover:bg-acao/20 focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-superficie-elevada"
              >
                <X size={14} weight="bold" aria-hidden />
              </Popover.Close>
            </div>
            <div className="min-h-0 overflow-y-auto px-4 pt-3 pb-4">
              <Popover.Description className="text-sm text-texto">{orientacao.finalidade}</Popover.Description>
              <dl className="mt-3 flex flex-col gap-3 text-sm">
                {orientacao.itens.map(({ campo, como, exemplo }) => (
                  <div key={campo} className="flex flex-col gap-1">
                    <dt className="font-semibold text-texto">{campo}</dt>
                    <dd className="text-texto">{como}</dd>
                    {exemplo && <dd className="self-start rounded-md bg-superficie px-2 py-0.5 text-texto-suave">{`Exemplo: ${exemplo}`}</dd>}
                  </div>
                ))}
              </dl>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
