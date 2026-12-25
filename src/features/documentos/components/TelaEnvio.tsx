"use client"

import { ArrowRight, Check } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import Link from "next/link"
import { useState, type FormEvent, type ReactNode } from "react"
import { ESTILO_LINK } from "@/components/layout/BarraJornada"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { Button, buttonVariants } from "@/components/ui/button"
import { editavel, type Impedimento, type Situacao } from "@/features/documentos/tipos"
import { primeiroNome } from "@/features/jornada/tipos"
import { TelaGuiada } from "@/features/prototipo/components/TelaGuiada"
import type { TipoDocumento } from "@/features/prototipo/tipos"

/** Um documento que pode ser enviado, com o endereço da edição e o que ainda falta preencher. */
export type Candidato = { id: string; nome: string; href: string; faltas: { nome: string; href: string }[] }

type Props = {
  tipo: TipoDocumento
  nome: string | null
  mentor: string | null
  representante: string | null
  situacao: Situacao
  impedimento: Impedimento | null
  /** Com mais de um, a escolha vem antes da confirmação. */
  planos: Candidato[]
  avisoPorEmail: boolean
  /** Só há um documento no app: depois do envio, não há outro em que seguir. */
  unico: boolean
  /** Termina com o documento enviado, ou falha: `RecusaError` traz o texto para a tela. */
  enviar(id: string): Promise<void>
}

const lista = new Intl.ListFormat("pt-BR")
const ACAO = buttonVariants({ className: "min-h-11" })
const ACAO_SECUNDARIA = buttonVariants({ variant: "outline", className: "min-h-11" })

/** "Marina, o seu plano" ou, sem o nome, "O seu plano". */
const chamar = (nome: string | null, frase: string) => (nome ? `${primeiroNome(nome)}, ${frase}` : frase.charAt(0).toUpperCase() + frase.slice(1))

const IMPEDIMENTOS: Record<Impedimento, { titulo: string; fala: string; acao: string | null; texto(representante: string | null): string }> = {
  sem_equipe: {
    titulo: "Crie a sua equipe",
    fala: "o seu plano continua aberto para edição enquanto a equipe se completa.",
    texto: () => "O envio é feito em equipe. Crie a sua e convide uma pessoa.",
    acao: "Criar equipe",
  },
  equipe_incompleta: {
    titulo: "Falta uma pessoa na equipe",
    fala: "o seu plano continua aberto para edição enquanto a equipe se completa.",
    texto: () => "A equipe precisa de duas pessoas para enviar. Convide um colega.",
    acao: "Ver equipe",
  },
  sem_mentor: {
    titulo: "A indicação do mentor está a caminho",
    fala: "o seu plano continua aberto para edição.",
    texto: () => "A equipe do CriarCE ainda vai indicar quem acompanha a sua startup. Enquanto isso, você pode revisar o plano.",
    acao: null,
  },
  nao_representante: {
    titulo: "O envio é de quem representa a equipe",
    fala: "o seu plano continua aberto para edição.",
    texto: (representante) => `Quem envia é ${representante ? `${representante}, que` : "a pessoa que"} representa a equipe. Avise que o plano está pronto.`,
    acao: "Ver equipe",
  },
}

export function TelaEnvio({ tipo, nome, mentor, representante, situacao, impedimento, planos, avisoPorEmail, unico, enviar }: Props) {
  const [escolhido, setEscolhido] = useState<string>()
  const envio = useMutation({ mutationFn: (id: string) => enviar(id), networkMode: "always" })
  const plano = planos.length > 1 ? planos.find(({ id }) => id === escolhido) : planos.at(0)
  const editar = plano?.href ?? (planos.length === 1 ? planos[0].href : "/planos")

  const tela = (titulo: string, fala: string, conteudo: ReactNode) => (
    <TelaGuiada tipo={tipo} titulo={titulo} pose="frente" fala={fala}>
      {conteudo}
    </TelaGuiada>
  )
  const continuar = (texto = "Continuar editando", estilo = ACAO_SECUNDARIA) => (
    <Link href={editar} className={estilo}>
      {texto}
    </Link>
  )
  const seguir = (
    <Link href={unico ? "/jornada" : "/planos"} className={ACAO}>
      {unico ? "Ver a jornada" : "Ver meus documentos"}
    </Link>
  )

  if (situacao === "em-avaliacao")
    return tela(
      "Documento em avaliação",
      `Documento enviado! Enquanto a avaliação acontece, você pode ${unico ? "rever o mapa da jornada" : "seguir em outro documento"}.`,
      seguir,
    )
  if (!editavel(situacao)) return tela("Documento aceito", "Este documento foi aceito e fica só para leitura.", seguir)

  if (impedimento) {
    const { titulo, fala, texto, acao } = IMPEDIMENTOS[impedimento]
    return tela(
      titulo,
      chamar(nome, fala),
      <>
        <p>{texto(representante)}</p>
        <div className="flex flex-wrap gap-3">
          {acao && (
            <Link href="/equipe" className={ACAO}>
              {acao}
            </Link>
          )}
          {continuar(undefined, acao ? ACAO_SECUNDARIA : ACAO)}
        </div>
      </>,
    )
  }
  if (planos.length === 0)
    return tela("Comece pelo seu plano", chamar(nome, "o envio fica disponível quando o seu plano estiver preenchido."), continuar("Ver meus documentos", ACAO))
  if (!plano)
    return tela(
      "Qual plano segue na jornada?",
      chamar(nome, `a sua equipe tem ${planos.length === 2 ? "dois" : planos.length} planos. Escolha qual segue na jornada.`),
      <Escolha planos={planos} escolher={setEscolhido} />,
    )

  const trocar = planos.length > 1 && (
    <Button variant="outline" className="min-h-11" onClick={() => (envio.reset(), setEscolhido(undefined))}>
      Escolher outro plano
    </Button>
  )
  const nomeDoPlano = planos.length > 1 && <p className="font-semibold wrap-anywhere">{plano.nome}</p>

  if (plano.faltas.length > 0)
    return tela(
      "Falta pouco para enviar",
      chamar(nome, `antes de enviar, complete: ${lista.format(plano.faltas.map((f) => f.nome))}.`),
      <>
        {nomeDoPlano}
        <ul className="flex flex-col">
          {plano.faltas.map((falta) => (
            <li key={falta.href + falta.nome}>
              <Link href={falta.href} className={ESTILO_LINK}>
                {falta.nome}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          {continuar()}
          {trocar}
        </div>
      </>,
    )

  const quemAvalia = mentor ?? "quem acompanha a sua startup"
  const pronto = tipo === "plano" ? "o essencial do seu plano está preenchido" : "você respondeu a todas as seções"
  const depois = [
    `${mentor ?? "Quem acompanha a sua startup"} recebe o documento para avaliar${tipo === "plano" ? ", com os dados dos empreendedores" : ""}.`,
    "A edição fica pausada para toda a equipe durante a avaliação.",
    ...(avisoPorEmail ? ["Você recebe um e-mail quando o parecer chegar."] : []),
  ]
  return tela(
    "Enviar para avaliação?",
    `${pronto.charAt(0).toUpperCase() + pronto.slice(1)}${nome ? `, ${primeiroNome(nome)}` : ""}. Revise com calma e, quando quiser, envie para ${quemAvalia}.`,
    <>
      {nomeDoPlano}
      <div className="flex flex-col gap-3 rounded-card border border-borda bg-superficie p-5">
        <h2 className="text-lg font-semibold">O que acontece depois</h2>
        <ul className="flex flex-col gap-2">
          {depois.map((item) => (
            <li key={item} className="flex gap-2">
              <Check size={16} aria-hidden className="mt-1 shrink-0 text-link" />
              <span className="min-w-0 wrap-anywhere">{item}</span>
            </li>
          ))}
        </ul>
      </div>
      <AvisoFalha erro={envio.error} acao="confirmar o envio" />
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11 aria-disabled:opacity-50" disabled={envio.isPending} focusableWhenDisabled onClick={() => envio.mutate(plano.id)}>
          Enviar ao mentor
          <ArrowRight size={16} aria-hidden />
        </Button>
        {continuar()}
        {trocar}
      </div>
    </>,
  )
}

function Escolha({ planos, escolher }: { planos: Candidato[]; escolher(id: string): void }) {
  const [semEscolha, setSemEscolha] = useState(false)

  function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const id = new FormData(evento.currentTarget).get("plano")
    if (typeof id === "string") return escolher(id)
    setSemEscolha(true)
    evento.currentTarget.querySelector("input")?.focus()
  }

  return (
    <form noValidate onSubmit={confirmar} className="flex w-full flex-col gap-4 rounded-card border border-borda bg-superficie p-5">
      <fieldset aria-describedby="escolha-definitiva" className="flex min-w-0 flex-col">
        <legend className="mb-1 font-semibold">Plano da jornada</legend>
        {planos.map(({ id, nome }) => (
          <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 wrap-anywhere">
            <input type="radio" name="plano" value={id} className="size-5 shrink-0 accent-acao" onChange={() => setSemEscolha(false)} />
            <span className="min-w-0">{nome}</span>
          </label>
        ))}
      </fieldset>
      <p id="escolha-definitiva" className="text-sm text-texto-suave">
        Esta escolha é definitiva. Os outros planos continuam como rascunhos.
      </p>
      {semEscolha && (
        <p role="alert" className="text-sm text-negativo">
          Escolha um plano para continuar.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" className="min-h-11">
          Continuar
        </Button>
        <Link href="/planos" className={ACAO_SECUNDARIA}>
          Voltar
        </Link>
      </div>
    </form>
  )
}
