"use client"

import { WarningCircle } from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Fragment, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { trechoNaoEnviado } from "@/features/documentos/trecho"
import { motivoDaPausa, type PlanoAberto } from "@/features/plano/cliente-planos"
import { manterMeuTexto, verTextoSalvo, voltarAoMeuTexto } from "@/features/plano/hooks"
import { analisarCaminho, ETAPAS, telaPorSlug, type ChaveSalvavel } from "@/lib/etapas"
import { cn } from "@/lib/utils"
import { usePlanStore, type Conflito } from "@/stores/usePlanStore"

const DO_DOCUMENTO = {
  fora_da_equipe: "Você não participa mais desta equipe. O texto não foi gravado. Copie o que precisar antes de sair desta tela.",
  outro_documento: "Este plano mudou de lugar. O texto não foi gravado. Copie o que precisar antes de sair desta tela.",
}

const nomeDaSecao = (secao: ChaveSalvavel) => {
  // Sem tela própria: o que o consultor deixou aparece no relatório.
  if (secao === "avaliacoes") return { nome: "Avaliação do consultor", slug: "relatorio" }
  if (secao === "parecer") return { nome: "Parecer do consultor", slug: "relatorio" }
  const etapa = ETAPAS.find(({ telas }) => telas.some((tela) => tela.secao === secao))!
  const telas = etapa.telas.filter((tela) => tela.secao === secao)
  // Uma seção de várias telas leva o nome da etapa.
  return { nome: telas.length > 1 ? etapa.nome : telas[0].nome, slug: telas[0].slug }
}

const LinkDaSecao = ({ id, secao, className }: { id: string; secao: ChaveSalvavel; className?: string }) => {
  const { nome, slug } = nomeDaSecao(secao)
  return (
    <Link href={`/planos/${id}/${slug}`} className={cn("-mx-2 inline-flex min-h-11 items-center px-2 underline underline-offset-4", className)}>
      {nome}
    </Link>
  )
}

/** Uma escolha por seção que mudou. O que impede gravar o documento inteiro aparece uma vez só. */
export function AvisosConflito({ id, aoResolver }: { id: string; aoResolver: () => void }) {
  const conflitos = usePlanStore((s) => s.conflitos)
  const tela = telaPorSlug(analisarCaminho(usePathname()).slug)?.tela
  const secoes = Object.entries(conflitos) as [ChaveSalvavel, Conflito][]
  const doDocumento = (["fora_da_equipe", "outro_documento"] as const).find((motivo) => secoes.some(([, c]) => c.motivo === motivo))
  // Fora da equipe não há texto a ler. Quem já via o outro ainda precisa voltar ao próprio, para copiá-lo.
  const escolhas = secoes.filter(([, { motivo, meu }]) => motivo === "secao_alterada" && (doDocumento !== "fora_da_equipe" || meu !== undefined))
  const naoEnviadas = secoes.filter(([, { motivo }]) => motivoDaPausa(motivo)).map(([secao]) => secao)
  if (secoes.length === 0) return null

  return (
    <div className="mb-6 flex flex-col gap-3 print:hidden">
      {doDocumento && <AvisoDocumento id={id} motivo={doDocumento} />}
      {naoEnviadas.length > 0 && <AvisoPausa id={id} secoes={naoEnviadas} />}
      {escolhas.map(([secao, { meu }]) => (
        <AvisoSecao
          key={secao}
          id={id}
          secao={secao}
          vendoSalvo={meu !== undefined}
          nomear={escolhas.length > 1 || secao !== tela?.secao}
          naTela={secao === tela?.secao || nomeDaSecao(secao).slug === tela?.slug}
          aoResolver={aoResolver}
        />
      ))}
    </div>
  )
}

export const Quadro = ({ titulo, texto, children }: { titulo?: ReactNode; texto: string; children: ReactNode }) => (
  <div className="flex flex-col gap-3 rounded-card border border-borda bg-superficie p-4 text-sm">
    {/* Sem aria-atomic, o nome da seção que surge ao mudar de tela faria o texto inteiro ser lido de novo. */}
    <div role="alert" aria-atomic={false} className="flex items-start gap-2">
      <WarningCircle size={20} weight="duotone" aria-hidden className="shrink-0 text-negativo" />
      <div className="min-w-0">
        {titulo}
        <p>{texto}</p>
      </div>
    </div>
    {children}
  </div>
)

// Os botões trocam de lugar com o estado: o segundo clique de um clique duplo cairia em uma escolha que a pessoa não fez.
const cliqueUnico = ({ detail }: MouseEvent) => detail < 2

function AvisoDocumento({ id, motivo }: { id: string; motivo: keyof typeof DO_DOCUMENTO }) {
  const queryClient = useQueryClient()
  const secoes = [...usePlanStore((s) => s.dirty)]
  // A lista guardada ainda traz o endereço antigo. O plano em uso só é esquecido na saída: ele está na tela.
  useEffect(() => queryClient.removeQueries({ queryKey: ["plans"] }), [queryClient])

  const esquecer = () => {
    queryClient.removeQueries({ queryKey: ["plan", id] })
    usePlanStore.getState().abandonar()
  }

  return (
    <Quadro texto={DO_DOCUMENTO[motivo]}>
      <p>
        Texto não salvo em:{" "}
        {secoes.map((secao, i) => (
          <Fragment key={secao}>
            <LinkDaSecao id={id} secao={secao} />
            {i < secoes.length - 1 ? ", " : "."}
          </Fragment>
        ))}
      </p>
      {/* onNavigate, e não onClick: abrir em outra aba mantém o texto nesta. */}
      <Link href="/planos" onNavigate={esquecer} className={buttonVariants({ variant: "outline", className: "min-h-11 self-start" })}>
        Ver meus documentos
      </Link>
    </Quadro>
  )
}

/** O envio de um colega pausou a edição antes de o texto ser salvo. Ele fica aqui para copiar, e nada é gravado sozinho depois. */
function AvisoPausa({ id, secoes }: { id: string; secoes: ChaveSalvavel[] }) {
  const plano = usePlanStore((s) => s.plano)
  const conflitos = usePlanStore((s) => s.conflitos)
  const queryClient = useQueryClient()

  const trechos = secoes.map((secao) => {
    const meu = conflitos[secao]?.meu
    // Até o texto enviado chegar, a comparação é com o último que o servidor confirmou.
    const salvo = queryClient.getQueryData<PlanoAberto>(["plan", id])
    return { nome: nomeDaSecao(secao).nome, titulo: <LinkDaSecao id={id} secao={secao} className="font-semibold" />, linhas: meu === undefined ? trechoNaoEnviado(plano?.[secao], salvo?.[secao]) : trechoNaoEnviado(meu, plano?.[secao]) }
  })

  return <TextoParaCopiar trechos={trechos} />
}

/** O que a pessoa escreveu em cada seção e não entrou no envio. */
export function TextoParaCopiar({ trechos }: { trechos: { nome: string; titulo: ReactNode; linhas: string[] }[] }) {
  const [copia, setCopia] = useState<string>()

  async function copiar() {
    const texto = trechos.filter(({ linhas }) => linhas.length > 0).map(({ nome, linhas }) => [nome, ...linhas].join("\n")).join("\n\n")
    try {
      await navigator.clipboard.writeText(texto)
      setCopia("Texto copiado.")
    } catch {
      setCopia("Não foi possível copiar. Selecione o texto acima e copie.")
    }
  }

  return (
    <Quadro
      titulo={<p className="font-semibold">O que você escreveu e não entrou no envio</p>}
      texto="A edição foi pausada antes de este texto ser salvo. Ele continua guardado nesta aba."
    >
      {trechos.map(({ nome, titulo, linhas }) => (
        <div key={nome} className="min-w-0">
          {titulo}
          {linhas.length === 0 && <p>Só houve texto apagado, e não há o que copiar.</p>}
          {linhas.map((linha) => (
            <p key={linha} className="break-words whitespace-pre-line">
              {linha}
            </p>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" className="min-h-11" disabled={trechos.every(({ linhas }) => linhas.length === 0)} onClick={copiar}>
          Copiar texto
        </Button>
        <p role="status">{copia}</p>
      </div>
    </Quadro>
  )
}

type PropsSecao = { id: string; secao: ChaveSalvavel; vendoSalvo: boolean; nomear: boolean; naTela: boolean; aoResolver: () => void }

function AvisoSecao({ id, secao, vendoSalvo, nomear, naTela, aoResolver }: PropsSecao) {
  const queryClient = useQueryClient()
  return (
    <EscolhaDeTexto
      titulo={nomear && <p className="font-semibold">{naTela ? nomeDaSecao(secao).nome : <LinkDaSecao id={id} secao={secao} className="-my-3" />}</p>}
      vendoSalvo={vendoSalvo}
      ver={() => verTextoSalvo(queryClient, id, secao)}
      manter={() => manterMeuTexto(queryClient, id, secao)}
      emAberto={() => Boolean(usePlanStore.getState().conflitos[secao])}
      usarSalvo={() => usePlanStore.getState().usarSalvo(secao)}
      voltarAoMeu={() => voltarAoMeuTexto(secao)}
      aoResolver={aoResolver}
    />
  )
}

type PropsEscolha = {
  titulo?: ReactNode
  /** Quando o que mudou não é uma seção. */
  mudou?: string
  rotuloVer?: string
  vendoSalvo: boolean
  ver: () => Promise<void>
  manter: () => Promise<void>
  emAberto: () => boolean
  usarSalvo: () => void
  voltarAoMeu: () => void
  aoResolver: () => void
}

/** A mesma seção mudou enquanto a pessoa escrevia: nenhum texto é substituído sem escolha. */
export function EscolhaDeTexto({
  titulo,
  mudou = "Esta seção mudou em outra janela ou por um colega.",
  rotuloVer = "Ver o texto do colega",
  vendoSalvo,
  ver,
  manter,
  emAberto,
  usarSalvo,
  voltarAoMeu,
  aoResolver,
}: PropsEscolha) {
  const acoes = useRef<HTMLDivElement>(null)
  const [lendo, setLendo] = useState(false)
  const [falhou, setFalhou] = useState(false)

  // Quem já foi digitar em outro lugar continua lá: o foco só segue quem ficou no aviso.
  const focoNoAviso = () => acoes.current?.contains(document.activeElement) || document.activeElement === document.body

  async function ler(escolher: () => Promise<void>) {
    setLendo(true)
    setFalhou(false)
    try {
      await escolher()
      if (!emAberto() && focoNoAviso()) aoResolver()
    } catch {
      setFalhou(true)
    } finally {
      setLendo(false)
    }
  }

  const usar = () => {
    usarSalvo()
    aoResolver()
  }

  // Os botões mudam com o estado. O foco vai para o que não descarta nada.
  const anterior = useRef(vendoSalvo)
  useEffect(() => {
    if (anterior.current === vendoSalvo) return
    anterior.current = vendoSalvo
    if (focoNoAviso()) acoes.current?.querySelector<HTMLElement>("[data-foco]")?.focus()
  }, [vendoSalvo])

  return (
    <Quadro
      titulo={titulo}
      texto={vendoSalvo ? "Este é o texto salvo. O seu continua guardado nesta aba." : `${mudou} O seu texto está na tela e ainda não foi salvo.`}
    >
      {falhou && (
        <p role="alert" className="text-negativo">
          Não foi possível ler o texto salvo. O seu continua na tela. Tente novamente.
        </p>
      )}
      <div ref={acoes} className="flex flex-wrap gap-2">
        {vendoSalvo ? (
          <>
            <Button key="usar" className="min-h-11" onClick={(evento) => cliqueUnico(evento) && usar()}>
              Usar este texto
            </Button>
            <Button key="voltar" data-foco variant="outline" className="min-h-11" onClick={voltarAoMeu}>
              Voltar ao meu
            </Button>
          </>
        ) : (
          <>
            <Button key="ver" data-foco variant="outline" className="min-h-11" disabled={lendo} focusableWhenDisabled onClick={() => ler(ver)}>
              {rotuloVer}
            </Button>
            <Button key="manter" variant="outline" className="min-h-11" disabled={lendo} focusableWhenDisabled onClick={(evento) => cliqueUnico(evento) && ler(manter)}>
              Manter o meu
            </Button>
          </>
        )}
      </div>
    </Quadro>
  )
}
