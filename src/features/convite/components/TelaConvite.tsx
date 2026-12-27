"use client"

import { FileText } from "@phosphor-icons/react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { TituloTela } from "@/components/layout/TituloTela"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { Button } from "@/components/ui/button"
import { DESTINOS, lerConta, pedirSaida } from "@/features/conta/cliente-conta"
import { useLeitura } from "@/features/conta/leitura"
import { aceitar, consultar, receberToken, type Aceite, type Consulta } from "@/features/convite/cliente-convite"
import { nomeCompleto, nomesDocumento } from "@/features/documentos/tipos"
import { estiloCampo, estiloCartao, estiloRotulo, estiloTitulo } from "@/features/entrada/components/estilos"
import { OpcoesEntrada } from "@/features/entrada/components/OpcoesEntrada"
import { repetirConsulta, trocarDePagina } from "@/features/plano/cliente-planos"
import { salvarAntesDeTrocar } from "@/features/plano/hooks"
import { RecusaError } from "@/lib/api"

type Props = { erro?: string; comEmail: boolean }

const BOTAO = "min-h-12 w-full aria-disabled:opacity-50"

// A recusa com texto do servidor aparece na hora: repetir o pedido só gastaria o limite de tentativas.
const repetir = (falhas: number, erro: Error) => !(erro instanceof RecusaError) && repetirConsulta(falhas, erro)

export function TelaConvite(props: Props) {
  const [recebido, setRecebido] = useState<ReturnType<typeof receberToken>>()

  useEffect(() => {
    const ler = () => setRecebido(receberToken())
    // Depois dos efeitos desta montagem, quando o Next já acompanha o history: antes disso, ele devolveria o token ao endereço.
    queueMicrotask(ler)
    window.addEventListener("hashchange", ler)
    return () => window.removeEventListener("hashchange", ler)
  }, [])

  if (!recebido) return <Carregando />
  if (!recebido.token) return <Cartao titulo="Abra o convite pelo link do e-mail." />
  return <Convite key={recebido.id} id={recebido.id} token={recebido.token} {...props} />
}

function Convite({ id, token, erro, comEmail }: Props & { id: number; token: string }) {
  const queryClient = useQueryClient()
  const queryKey = ["convite", id]
  const { data: consulta, error, isFetching, isFetchedAfterMount, refetch } = useLeitura(queryKey, () => consultar(token), repetir)

  async function mostrar(nova: Consulta) {
    // Uma consulta pedida antes traria a situação anterior de volta.
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<Consulta>(queryKey, nova)
  }

  if (!consulta && !isFetchedAfterMount) return <Carregando />
  if (!consulta)
    return (
      <Cartao key="falha" titulo="Você recebeu um convite">
        {error ? <AvisoFalha erro={error} acao="abrir o convite" /> : <p role="status">Carregando</p>}
        <Button variant="outline" className={BOTAO} disabled={isFetching} focusableWhenDisabled onClick={() => void refetch()}>
          Tentar novamente
        </Button>
      </Cartao>
    )

  if (consulta.situacao === "sem-sessao")
    return (
      <Cartao key="entrar" titulo="Você recebeu um convite" texto="Entre com o e-mail que recebeu o convite.">
        <OpcoesEntrada erro={erro} comEmail={comEmail} destino="convite" />
      </Cartao>
    )
  if (consulta.situacao === "outro-email") return <OutroEmail aoSair={() => mostrar({ situacao: "sem-sessao" })} />
  if (consulta.situacao === "recusado") return <Recusado texto={consulta.texto} />
  if (consulta.situacao === "valido" && consulta.tipo === "mentor")
    return <ConfirmarMentor token={token} nomeSugerido={consulta.nomeSugerido} aoImpedir={mostrar} />
  if (consulta.situacao === "valido")
    return <ConfirmarEquipe token={token} consulta={consulta} aoImpedir={mostrar} />
  return (
    <Cartao key="indisponivel" titulo="Convite não disponível">
      <p>Este convite não está mais disponível. Peça um novo a quem convidou você.</p>
    </Cartao>
  )
}

function OutroEmail({ aoSair }: { aoSair: () => Promise<void> }) {
  const saida = useMutation({
    mutationFn: async () => {
      if (!(await pedirSaida())) throw new RecusaError("Não foi possível sair. Tente novamente.")
    },
    networkMode: "always",
    onSuccess: aoSair,
  })
  return (
    <Cartao titulo="Este convite é de outro e-mail">
      <p>Para aceitar, entre com o e-mail que recebeu o convite.</p>
      <AvisoFalha erro={saida.error} />
      <Button className={`${BOTAO} h-auto py-2 whitespace-normal`} disabled={saida.isPending} focusableWhenDisabled onClick={() => saida.mutate()}>
        <span>
          Sair e entrar com outro <span className="whitespace-nowrap">e-mail</span>
        </span>
      </Button>
    </Cartao>
  )
}

function Recusado({ texto }: { texto: string }) {
  const ida = useMutation({
    mutationFn: lerConta,
    networkMode: "always",
    onSuccess: ({ tipo }) => window.location.assign(DESTINOS[tipo]),
  })
  return (
    <Cartao titulo="Você recebeu um convite">
      <p>{texto}</p>
      <AvisoFalha erro={ida.error} acao="carregar sua conta" />
      <Button className={BOTAO} disabled={ida.isPending} focusableWhenDisabled onClick={() => ida.mutate()}>
        Ir para a minha conta
      </Button>
    </Cartao>
  )
}

type AoImpedir = (consulta: Consulta) => Promise<void>

const useAceite = (mutationFn: () => Promise<Aceite>, aoImpedir: AoImpedir, onError?: () => void) =>
  useMutation({
    mutationFn,
    networkMode: "always",
    onSuccess: (aceite) => {
      if (aceite.situacao !== "aceito") return aoImpedir(aceite)
      // Página inteira: descarta o que foi lido antes do aceite, e a guarda da área lê o tipo novo.
      return trocarDePagina(aceite.tipo === "mentor" ? DESTINOS.mentor : DESTINOS.startup)
    },
    onError,
  })

type ParaEquipe = Extract<Consulta, { tipo: "equipe" }>
type PropsEquipe = { token: string; consulta: ParaEquipe; aoImpedir: AoImpedir }

/** Há um documento novo na conta, ou a equipe passou a ter um que a pessoa também tem. */
const mudaram = (antes: ParaEquipe, agora: ParaEquipe) =>
  agora.documentos.some(({ id }) => !antes.documentos.some((visto) => visto.id === id)) || agora.repetidos.some((tipo) => !antes.repetidos.includes(tipo))

function ConfirmarEquipe({ token, consulta, aoImpedir }: PropsEquipe) {
  const { startup, documentos, repetidos } = consulta
  const levados = documentos.filter(({ tipo }) => !repetidos.includes(tipo))
  const queryClient = useQueryClient()
  const envio = useAceite(async () => {
    await salvarAntesDeTrocar(queryClient)
    // Um documento criado depois da consulta, em outra aba ou pela equipe. Reler a cada volta para a aba gastaria o limite por IP, que é também o do login.
    const atual = await consultar(token)
    if (atual.situacao !== "valido") return atual
    if (atual.tipo === "equipe" && mudaram(consulta, atual)) {
      await aoImpedir(atual)
      throw new RecusaError("Os seus documentos mudaram. Confira a lista antes de aceitar.")
    }
    return aceitar(token)
  }, aoImpedir)

  return (
    <Cartao titulo={`Convite para a equipe da ${startup}`} texto="Você passa a ver e editar a jornada e os documentos da equipe.">
      {documentos.length === 0 && <p>Você ainda não tem documentos para levar à equipe.</p>}
      {levados.length > 0 && (
        <>
          <p>Os colegas passam a ver e editar estes documentos seus:</p>
          <ul className="grid gap-3">
            {levados.map((documento) => (
              <li key={documento.id} className="flex items-start gap-2">
                <FileText size={16} aria-hidden className="mt-1 shrink-0 text-link" />
                <span className="min-w-0 wrap-anywhere">{nomeCompleto(documento)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-white/75">Se você sair da equipe, volta a eles como estavam no dia da entrada.</p>
        </>
      )}
      {repetidos.map((tipo) => (
        <p key={tipo}>
          A equipe já tem um {nomesDocumento[tipo]}. O seu fica guardado na sua conta e volta se você sair. Copie dele o que quiser aproveitar.
        </p>
      ))}
      <AvisoFalha erro={envio.error} acao="aceitar o convite" />
      <Button className={BOTAO} disabled={envio.isPending} focusableWhenDisabled onClick={() => envio.mutate()}>
        Aceitar convite
      </Button>
    </Cartao>
  )
}

type PropsMentor = { token: string; nomeSugerido: string | null; aoImpedir: AoImpedir }

function ConfirmarMentor({ token, nomeSugerido, aoImpedir }: PropsMentor) {
  const [nome, setNome] = useState(nomeSugerido ?? "")
  const campo = useRef<HTMLInputElement>(null)
  const envio = useAceite(
    () => aceitar(token, nome),
    aoImpedir,
    () => campo.current?.focus(),
  )

  // O botão inativo continua a receber foco, e por isso o Enter no campo ainda envia o formulário.
  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!envio.isPending) envio.mutate()
  }

  return (
    <Cartao titulo="Convite para a mentoria" texto="Confirme o seu nome. Ele aparece nos pareceres que você assinar.">
      <form noValidate onSubmit={enviar} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nome" className={estiloRotulo}>
            Nome
          </label>
          <input
            ref={campo}
            id="nome"
            type="text"
            autoComplete="name"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            aria-invalid={envio.error instanceof RecusaError}
            aria-describedby="nome-aviso"
            className={estiloCampo}
          />
          <div id="nome-aviso" className="empty:hidden">
            <AvisoFalha erro={envio.error} acao="aceitar o convite" />
          </div>
        </div>
        <Button type="submit" className={BOTAO} disabled={envio.isPending} focusableWhenDisabled>
          Aceitar convite
        </Button>
      </form>
    </Cartao>
  )
}

const Carregando = () => (
  <div className={estiloCartao}>
    <p id="entrada-titulo" role="status" className="text-white/75">
      Carregando
    </p>
  </div>
)

function Cartao({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className={`${estiloCartao} flex flex-col gap-4`}>
      <div>
        <TituloTela id="entrada-titulo" className={estiloTitulo}>
          {titulo}
        </TituloTela>
        {texto && <p className="text-sm text-white/75">{texto}</p>}
      </div>
      {children}
    </div>
  )
}
