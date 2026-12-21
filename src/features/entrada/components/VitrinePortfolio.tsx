"use client"

import { Dialog } from "@base-ui/react/dialog"
import { ArrowSquareOut, CaretLeft, CaretRight, Pause, Play, SquaresFour, X } from "@phosphor-icons/react"
import Image from "next/image"
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import { CartaoStartup } from "@/features/entrada/components/CartaoStartup"
import { STARTUPS_PORTFOLIO, type StartupPortfolio } from "@/features/entrada/startups-portfolio"

/** px/s do fluxo; os segundos por quadro em globals.css (.vitrine) seguem esta velocidade. */
const VELOCIDADE = 40
const CONSULTA_REDUZIDO = "(prefers-reduced-motion: reduce)"

function assinarMovimento(aviso: () => void) {
  const consulta = window.matchMedia?.(CONSULTA_REDUZIDO)
  consulta?.addEventListener("change", aviso)
  return () => consulta?.removeEventListener("change", aviso)
}
const useMovimentoReduzido = () =>
  useSyncExternalStore(assinarMovimento, () => window.matchMedia?.(CONSULTA_REDUZIDO).matches ?? false, () => false)

/** Quanto a trilha já andou para a esquerda, lido do transform da animação em curso. */
function deslocamento(trilha: HTMLElement | null) {
  const transform = trilha ? getComputedStyle(trilha).transform : "none"
  return !transform || transform === "none" ? 0 : -new DOMMatrixReadOnly(transform).m41
}

const BOTAO_CABECALHO =
  "inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-bold text-white/80 transition-colors duration-200 outline-none hover:border-white/40 hover:text-white focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-black"
const BOTAO_ICONE =
  "inline-flex size-11 items-center justify-center rounded-full border border-white/15 text-white/80 transition-colors duration-200 outline-none hover:border-white/40 hover:text-white focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-black"
const FUNDO_DIALOGO =
  "esmaecer-suave fixed inset-0 z-40 bg-black/70 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0"
const JANELA_DIALOGO =
  "esmaecer-suave fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-neutral-950 text-white shadow-2xl transition-[opacity,scale] duration-200 ease-padrao outline-none data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0"

function Quadros({ startups, aoAbrir }: { startups: readonly StartupPortfolio[]; aoAbrir: (s: StartupPortfolio) => void }) {
  return startups.map((s) => (
    <li key={s.nome} className="flex w-(--card-w) shrink-0 snap-start">
      <CartaoStartup startup={s} aoAbrir={() => aoAbrir(s)} />
    </li>
  ))
}

/**
 * Vitrine do portfólio em fluxo contínuo: duas cópias da lista andam juntas e a segunda, oculta para leitores
 * de tela e teclado, fecha a emenda com o mesmo espaço. Pausa no hover, no foco, fora da tela e com diálogo aberto.
 * Pausada pelo botão ou com movimento reduzido, vira faixa rolável com encaixe e botões Anterior/Próximo.
 * A ordem chega embaralhada do servidor (embaralharPortfolio), sem divergência na hidratação.
 */
export function VitrinePortfolio({ startups = STARTUPS_PORTFOLIO }: { startups?: readonly StartupPortfolio[] }) {
  const reduzido = useMovimentoReduzido()
  const [pausado, setPausado] = useState(false)
  const [visivel, setVisivel] = useState(true)
  const [posicao, setPosicao] = useState(0)
  const [selecionada, setSelecionada] = useState<StartupPortfolio | null>(null)
  const [detalheAberto, setDetalheAberto] = useState(false)
  const [listaAberta, setListaAberta] = useState(false)
  const [bordas, setBordas] = useState({ esq: false, dir: true })
  const [duracao, setDuracao] = useState<number>()
  const secao = useRef<HTMLElement>(null)
  const trilha = useRef<HTMLDivElement>(null)
  const faixa = useRef<HTMLUListElement>(null)

  const manual = reduzido || pausado
  const parado = !visivel || detalheAberto || listaAberta
  const mascara = { "--borda-esq": bordas.esq ? "3rem" : "0px", "--borda-dir": bordas.dir ? "3rem" : "0px" } as CSSProperties

  // Faixa rolável: cada lado esmaece só depois que a rolagem passa do centro do primeiro (ou do último) quadro.
  function medirBordas() {
    const el = faixa.current
    const quadro = el?.firstElementChild as HTMLElement | null
    if (!el || !quadro) return
    const meio = quadro.offsetWidth / 2
    setBordas({ esq: el.scrollLeft > meio, dir: el.scrollWidth - el.clientWidth - el.scrollLeft > meio })
  }

  // Fluxo: velocidade constante qualquer que seja a largura do quadro (ela acompanha a altura da coluna).
  useLayoutEffect(() => {
    const el = trilha.current
    if (manual || !el || typeof ResizeObserver === "undefined") return
    const medir = () => setDuracao(el.scrollWidth / 2 / VELOCIDADE)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [manual])

  // Fluxo: sem começo nem fim, o lado esquerdo esmaece quando o primeiro quadro passa do centro e assim fica.
  useEffect(() => {
    if (manual) return
    const relogio = setInterval(() => {
      const quadro = trilha.current?.querySelector("li")
      const passou = !!quadro && deslocamento(trilha.current) > quadro.offsetWidth / 2
      setBordas({ esq: passou, dir: true })
      if (passou) clearInterval(relogio)
    }, 250)
    return () => clearInterval(relogio)
  }, [manual])

  useEffect(() => {
    const el = secao.current
    if (!el || typeof IntersectionObserver === "undefined") return
    const observador = new IntersectionObserver(([entrada]) => setVisivel(entrada.isIntersecting))
    observador.observe(el)
    return () => observador.disconnect()
  }, [])

  // Ao pausar, a faixa rolável abre no ponto em que o fluxo parou.
  useLayoutEffect(() => {
    if (!manual || !faixa.current) return
    faixa.current.scrollLeft = posicao
    medirBordas()
  }, [manual, posicao])

  function alternarFluxo() {
    setPosicao(pausado ? (faixa.current?.scrollLeft ?? 0) : deslocamento(trilha.current))
    setPausado(!pausado)
  }

  function rolar(sentido: 1 | -1) {
    const el = faixa.current
    const quadro = el?.firstElementChild as HTMLElement | null
    if (!el || !quadro) return
    const passo = quadro.offsetWidth + parseFloat(getComputedStyle(el).columnGap || "0")
    el.scrollBy({ left: sentido * passo, behavior: reduzido ? "auto" : "smooth" })
  }

  function abrir(startup: StartupPortfolio) {
    setSelecionada(startup)
    setListaAberta(false)
    setDetalheAberto(true)
  }

  const emOrdemAlfabetica = [...startups].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))

  return (
    <section
      ref={secao}
      aria-labelledby="titulo-portfolio-criarce"
      className="vitrine flex min-w-0 flex-col"
      style={{ "--reserva": manual ? "4.25rem" : "0.5rem" } as CSSProperties}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <h2 id="titulo-portfolio-criarce" className="text-xs font-bold tracking-[0.2em] text-white/60 uppercase">
          Startups do portfólio <span className="tracking-normal text-white/40">· {startups.length}</span>
        </h2>
        <div className="ml-auto flex items-center gap-2">
          {!reduzido && (
            <button type="button" onClick={alternarFluxo} className={BOTAO_CABECALHO}>
              {pausado ? <Play size={16} weight="fill" aria-hidden /> : <Pause size={16} weight="fill" aria-hidden />}
              {pausado ? "Retomar fluxo" : "Pausar fluxo"}
            </button>
          )}
          <button type="button" onClick={() => setListaAberta(true)} className={BOTAO_CABECALHO}>
            <SquaresFour size={16} weight="bold" aria-hidden />
            Ver portfólio completo
          </button>
        </div>
      </div>

      {manual ? (
        <>
          <ul
            ref={faixa}
            aria-label="Startups do portfólio"
            onScroll={medirBordas}
            style={mascara}
            className="vitrine-mascara flex min-h-0 flex-1 snap-x snap-mandatory gap-(--card-gap) overflow-x-auto pb-3 [scrollbar-color:rgb(255_255_255/.25)_transparent] [scrollbar-width:thin]"
          >
            <Quadros startups={startups} aoAbrir={abrir} />
          </ul>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => rolar(-1)} aria-label="Anterior" className={BOTAO_ICONE}>
              <CaretLeft size={18} weight="bold" aria-hidden />
            </button>
            <button type="button" onClick={() => rolar(1)} aria-label="Próximo" className={BOTAO_ICONE}>
              <CaretRight size={18} weight="bold" aria-hidden />
            </button>
          </div>
        </>
      ) : (
        <div style={mascara} className="vitrine-mascara group/fluxo min-h-0 flex-1 overflow-hidden py-1">
          <div
            ref={trilha}
            className="vitrine-fluxo flex h-full w-max group-focus-within/fluxo:[animation-play-state:paused] group-hover/fluxo:[animation-play-state:paused]"
            style={{
              animationDuration: duracao ? `${duracao}s` : undefined,
              animationDelay: `${-posicao / VELOCIDADE}s`,
              animationPlayState: parado ? "paused" : undefined,
            }}
          >
            <ul aria-label="Startups do portfólio" className="flex gap-(--card-gap) pr-(--card-gap)">
              <Quadros startups={startups} aoAbrir={abrir} />
            </ul>
            <ul aria-hidden inert className="flex gap-(--card-gap) pr-(--card-gap)">
              <Quadros startups={startups} aoAbrir={abrir} />
            </ul>
          </div>
        </div>
      )}

      <Dialog.Root open={detalheAberto} onOpenChange={setDetalheAberto}>
        <Dialog.Portal>
          <Dialog.Backdrop className={FUNDO_DIALOGO} />
          <Dialog.Popup className={`${JANELA_DIALOGO} w-[min(36rem,calc(100vw-2rem))]`}>
            {selecionada && (
              <>
                <div className="relative aspect-[16/10] w-full bg-white/5">
                  <Image src={selecionada.foto} alt={`Foto da ${selecionada.nome}`} fill sizes="(min-width: 640px) 36rem, 100vw" className="object-cover" />
                  <Dialog.Close aria-label="Fechar" className={`${BOTAO_ICONE} absolute top-3 right-3 border-white/30 bg-black/60 backdrop-blur`}>
                    <X size={18} weight="bold" aria-hidden />
                  </Dialog.Close>
                </div>
                <div className="flex flex-col gap-3 p-6">
                  <p className="self-start rounded-full bg-white px-3 py-1 text-[11px] font-bold tracking-wide text-black uppercase">{selecionada.segmento}</p>
                  <Dialog.Title className="text-2xl font-extrabold">{selecionada.nome}</Dialog.Title>
                  <Dialog.Description className="text-base leading-relaxed text-white/80">{selecionada.descricao}</Dialog.Description>
                  <a
                    href="https://criarce.info"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-2 self-start rounded-full text-sm font-bold text-destaque underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-foco focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-950"
                  >
                    Conhecer o CriarCE
                    <ArrowSquareOut size={16} weight="bold" aria-hidden />
                  </a>
                </div>
              </>
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={listaAberta} onOpenChange={setListaAberta}>
        <Dialog.Portal>
          <Dialog.Backdrop className={FUNDO_DIALOGO} />
          <Dialog.Popup className={`${JANELA_DIALOGO} w-[min(56rem,calc(100vw-2rem))] p-6`}>
            <div className="mb-4 flex items-center justify-between gap-4">
              <Dialog.Title className="text-xl font-extrabold">Portfólio completo · {startups.length} startups</Dialog.Title>
              <Dialog.Close aria-label="Fechar" className={BOTAO_ICONE}>
                <X size={18} weight="bold" aria-hidden />
              </Dialog.Close>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {emOrdemAlfabetica.map((s) => (
                <li key={s.nome}>
                  <button
                    type="button"
                    onClick={() => abrir(s)}
                    className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-2 text-left transition-colors duration-200 outline-none hover:border-destaque focus-visible:ring-2 focus-visible:ring-foco"
                  >
                    <span className="relative aspect-[16/10] w-20 shrink-0 overflow-hidden rounded-lg bg-white/5">
                      <Image src={s.foto} alt="" fill sizes="80px" className="object-cover" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-bold">{s.nome}</span>
                      <span className="truncate text-xs tracking-wide text-white/60 uppercase">{s.segmento}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  )
}
