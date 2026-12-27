"use client"

import { Check, FileText } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from "react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { Button } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { Personagem } from "@/components/ui/personagem"
import { FormularioConvite, ListaConvites, useConcluidas } from "@/features/convite/components/ConvitesEnviados"
import { FORA_DA_EQUIPE, type AcoesEquipe, type Equipe, type LeituraEquipe, type Pessoa } from "@/features/equipe/tipos"
import { primeiroNome } from "@/features/jornada/tipos"
import { nomeCompleto } from "@/features/documentos/tipos"

/** `comEnvios` e `comLista`: há documento enviado ou lista recebida, ou não se sabe. */
type Props = { dados: LeituraEquipe; acoes: AcoesEquipe; comEnvios: boolean; comLista: boolean }

const PAINEL = "grid content-start gap-4 rounded-card border border-borda bg-superficie p-5"
const SUAVE = "text-sm text-texto-suave"
const BOTAO = "min-h-11 aria-disabled:opacity-50"

// O servidor sempre manda um dos dois.
const nomeDe = ({ nome, email }: Pessoa) => nome ?? email ?? ""
const chamar = ({ nome, email }: Pessoa) => (nome ? primeiroNome(nome) : (email ?? ""))

/** O que dizer quando a pessoa sai da equipe ou a função dela muda com a tela aberta. `undefined`: nada mudou. */
function explicar(antes: Equipe | null, agora: Equipe | null): string | undefined {
  if (antes?.id !== agora?.id) return antes ? FORA_DA_EQUIPE : ""
  const quem = agora?.pessoas.find(({ papel }) => papel === "representante")
  if (!quem || antes?.representante === agora?.representante) return undefined
  return `${quem.voce ? "Você" : nomeDe(quem)} agora representa a equipe.`
}

export function TelaEquipe({ dados: { equipe, documentos, temPerfil, startup }, acoes, comEnvios, comLista }: Props) {
  const router = useRouter()
  const [anterior, setAnterior] = useState(equipe)
  const [aviso, setAviso] = useState("")
  const regiao = useRef<HTMLParagraphElement>(null)
  const semPerfil = !equipe && !temPerfil

  if (anterior !== equipe) {
    setAnterior(equipe)
    setAviso(explicar(anterior, equipe) ?? aviso)
  }

  // A equipe usa o nome da startup, que vem das boas-vindas.
  useEffect(() => {
    if (semPerfil) router.replace("/jornada/boas-vindas")
  }, [semPerfil, router])

  // A mudança pode ter retirado o botão ou o campo que tinha o foco.
  useEffect(() => {
    if (aviso && document.activeElement === document.body) regiao.current?.focus()
  }, [aviso])

  if (semPerfil) return null

  return (
    <>
      <BarraJornada variante="startup" />
      <main className={CORPO_TELA}>
        {/* Sempre na página, para o leitor de tela anunciar o que chega depois. */}
        <p ref={regiao} tabIndex={-1} role="status" className="rounded-card border border-borda bg-superficie p-4 text-sm wrap-anywhere empty:sr-only">
          {aviso}
        </p>
        {/* A chave fecha uma confirmação aberta sobre a equipe anterior. */}
        {equipe ? <ComEquipe key={equipe.id} equipe={equipe} acoes={acoes} comEnvios={comEnvios} comLista={comLista} /> : <SemEquipe startup={startup} documentos={documentos} criar={acoes.criar} />}
      </main>
    </>
  )
}

const MUDANCAS = [
  "Quem aceitar o seu convite passa a editar com você.",
  "Você representa a equipe: convida colegas e encerra participações.",
  "Enquanto a equipe tiver só você, é possível desfazê-la e receber os documentos de volta.",
]

const Item = ({ icone: Icone, children }: { icone: typeof Check; children: ReactNode }) => (
  <li className="flex items-start gap-2">
    <Icone size={16} aria-hidden className="mt-1 shrink-0 text-link" />
    <span className="min-w-0 wrap-anywhere">{children}</span>
  </li>
)

function SemEquipe({ startup, documentos, criar }: Pick<LeituraEquipe, "startup" | "documentos"> & Pick<AcoesEquipe, "criar">) {
  const criacao = useMutation({ mutationFn: criar, networkMode: "always" })

  return (
    <>
      <Personagem pose="frente">
        Aqui fica a sua equipe. Convide quem constrói a startup com você, para preencherem os documentos juntos.
      </Personagem>
      <div className="flex flex-col gap-2">
        <TituloTela>{`Equipe da ${startup}`}</TituloTela>
        <p>Com a equipe, você e os seus colegas veem e editam a mesma jornada e os mesmos documentos.</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,400px),1fr))] gap-4">
        <section className={PAINEL}>
          <h2 className="text-lg font-semibold">O que muda</h2>
          <ul className="grid gap-3">
            {MUDANCAS.map((mudanca) => (
              <Item key={mudanca} icone={Check}>
                {mudanca}
              </Item>
            ))}
          </ul>
        </section>
        <section className={PAINEL}>
          <h2 className="text-lg font-semibold">Documentos que passam a ser da equipe</h2>
          {documentos.length === 0 ? (
            <p>Você ainda não tem documentos. Os que a equipe criar ficam visíveis para todos.</p>
          ) : (
            <>
              <ul className="grid gap-3">
                {documentos.map((documento) => (
                  <Item key={documento.id} icone={FileText}>
                    {nomeCompleto(documento)}
                  </Item>
                ))}
              </ul>
              <p className={SUAVE}>Os colegas passam a ver estes documentos quando aceitarem o convite.</p>
            </>
          )}
        </section>
      </div>
      <div className="flex flex-col items-start gap-3">
        <AvisoFalha erro={criacao.error} />
        <Button className={BOTAO} disabled={criacao.isPending} focusableWhenDisabled onClick={() => criacao.mutate()}>
          Criar equipe
        </Button>
      </div>
    </>
  )
}

const oQueFica = (comEnvios: boolean, comLista: boolean) =>
  comEnvios || comLista ? ` Envios, pareceres${comLista ? ", listas de compras" : ""} e fases concluídas ficam guardados com esta equipe e não passam à próxima.` : ""

type Pergunta = Pick<ComponentProps<typeof Confirmacao>, "titulo" | "efeito" | "acao" | "confirmar">

function ComEquipe({ equipe, acoes, comEnvios, comLista }: Omit<Props, "dados"> & { equipe: Equipe }) {
  const { startup, situacao, representante, pessoas, convites, emailConfigurado } = equipe
  const formada = situacao === "formada"
  const comuns = { emailConfigurado, ...useConcluidas() }
  const titulo = useRef<HTMLHeadingElement>(null)
  // Fora da linha da pessoa, que sai da lista quando a participação termina.
  const [pergunta, setPergunta] = useState<Pergunta & { origem: HTMLElement }>()
  const perguntar = (nova: Pergunta) => (evento: MouseEvent<HTMLElement>) => setPergunta({ ...nova, origem: evento.currentTarget })

  const encerrar = (pessoa: Pessoa): Pergunta => ({
    titulo: `Encerrar a participação de ${nomeDe(pessoa)}?`,
    efeito: `Os documentos ficam com a equipe. ${chamar(pessoa)} volta aos que trouxe, como estavam no dia da entrada.`,
    acao: "Encerrar participação",
    confirmar: () => acoes.encerrar(pessoa.id),
  })
  const representar = (pessoa: Pessoa): Pergunta => ({
    titulo: `Passar a representação a ${nomeDe(pessoa)}?`,
    efeito: `${chamar(pessoa)} passa a convidar colegas e a encerrar participações. Você continua na equipe, como integrante.`,
    acao: "Passar representação",
    confirmar: () => acoes.representar(pessoa.id),
  })
  const sair: Pergunta = {
    titulo: `Sair da equipe da ${startup}?`,
    efeito: "Os documentos ficam com a equipe. Você volta aos que trouxe, como estavam no dia da entrada.",
    acao: "Sair da equipe",
    confirmar: acoes.sair,
  }
  const desfazer: Pergunta = {
    titulo: `Desfazer a equipe da ${startup}?`,
    efeito: `Os documentos voltam para a sua conta, no estado mais recente. Se você guardou um do mesmo tipo ao entrar, vale o da equipe. Os convites pendentes e o vínculo com o mentor terminam.${oQueFica(comEnvios, comLista)}`,
    acao: "Desfazer equipe",
    confirmar: acoes.desfazer,
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <TituloTela>{`Equipe da ${startup}`}</TituloTela>
          <Etiqueta tom={formada ? "aceito" : "info"}>
            {formada && <Check size={12} weight="bold" aria-hidden />}
            {formada ? "Equipe formada" : "Equipe em formação"}
          </Etiqueta>
        </div>
        <p>{formada ? "Vocês veem a mesma jornada e os mesmos documentos." : "A equipe fica formada com a segunda pessoa. Até lá, tudo continua editável."}</p>
      </div>
      <section className={PAINEL}>
        <h2 ref={titulo} tabIndex={-1} className="text-lg font-semibold outline-none">
          Pessoas
        </h2>
        <ul>
          {pessoas.map((pessoa) => (
            <li key={pessoa.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda py-3">
              <div className="min-w-0 flex-[1_1_220px] wrap-anywhere">
                <strong>
                  {nomeDe(pessoa)}
                  {pessoa.voce && " (você)"}
                </strong>
                {pessoa.funcao && <p className={SUAVE}>{pessoa.funcao}</p>}
              </div>
              {pessoa.papel === "representante" && <Etiqueta>Representante</Etiqueta>}
              {representante && !pessoa.voce && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className={BOTAO} aria-label={`Passar representação: ${nomeDe(pessoa)}`} onClick={perguntar(representar(pessoa))}>
                    Passar representação
                  </Button>
                  <Button variant="outline" className={BOTAO} aria-label={`Encerrar: ${nomeDe(pessoa)}`} onClick={perguntar(encerrar(pessoa))}>
                    Encerrar
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      {convites && (
        <section className={PAINEL}>
          <h2 className="text-lg font-semibold">Convites</h2>
          {convites.length > 0 && <ListaConvites convites={convites} acoes={acoes} {...comuns} />}
          <FormularioConvite id="colega" rotulo="E-mail do colega" botao="Convidar colega" convidar={acoes.convidar} {...comuns} />
        </section>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {representante && !formada ? (
          <Button key="desfazer" variant="outline" className={BOTAO} onClick={perguntar(desfazer)}>
            Desfazer equipe
          </Button>
        ) : (
          <Button
            key="sair"
            variant="outline"
            className={BOTAO}
            disabled={representante}
            focusableWhenDisabled
            aria-describedby={representante ? "sair-explicacao" : undefined}
            onClick={perguntar(sair)}
          >
            Sair da equipe
          </Button>
        )}
        {representante && formada && (
          <p id="sair-explicacao" className={SUAVE}>
            Para sair, passe antes a representação a um colega.
          </p>
        )}
      </div>
      {pergunta && <Confirmacao {...pergunta} destino={titulo} aoFechar={() => setPergunta(undefined)} />}
    </>
  )
}
