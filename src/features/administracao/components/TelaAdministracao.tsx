"use client"

import { Check } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { useEffect, useRef, useState, type ComponentProps, type FormEvent } from "react"
import { z } from "zod"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { AvisoFalha } from "@/components/shared/AvisoFalha"
import { estiloControle } from "@/components/shared/CampoFormulario"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { Button } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { NAO_SAIU, type AcoesAdministracao, type Convite, type DadosAdministracao, type SituacaoConvite } from "@/features/administracao/tipos"
import { RecusaError } from "@/lib/api"
import { formatarDataExtenso } from "@/lib/formatters"

type Props = { dados: DadosAdministracao; acoes: AcoesAdministracao }

const ENVIADO = "Convite enviado."
const FORMATO = "Informe um e-mail válido."

// A mesma validação de `Email`, na API.
const emailValido = z.string().trim().pipe(z.email().max(255))

/** Instante da última ação concluída em cada endereço. */
type Concluidas = Record<string, number>

// Uma ação concluída resolve os erros anteriores do mesmo endereço, no formulário e na linha.
const erroVigente = (envio: { error: Error | null; submittedAt: number }, email: string, concluidas: Concluidas) =>
  envio.submittedAt < (concluidas[email] ?? 0) ? null : envio.error

// Como a API grava o endereço.
const normalizar = (email: string) => email.trim().toLowerCase()

type Situacao = { texto: string; tom: ComponentProps<typeof Etiqueta>["tom"]; data?: string; reenvia?: boolean; cancela?: boolean }
const SITUACOES: Record<SituacaoConvite, Situacao> = {
  pendente: { texto: "Pendente", tom: "info", data: "Válido até", reenvia: true, cancela: true },
  "nao-enviado": { texto: "Não enviado", tom: "alerta", reenvia: true, cancela: true },
  vencido: { texto: "Vencido", tom: "neutro", data: "Valeu até", reenvia: true },
  cancelado: { texto: "Cancelado", tom: "neutro", data: "Cancelado em" },
  aceito: { texto: "Aceito", tom: "aceito", data: "Aceito em" },
}

export function TelaAdministracao({ dados: { convites, emailConfigurado }, acoes }: Props) {
  const [concluidas, setConcluidas] = useState<Concluidas>({})
  const aoConcluir = (email: string) => setConcluidas((atuais) => ({ ...atuais, [email]: Date.now() }))

  return (
    <>
      <BarraJornada variante="criarce" atual="administracao" />
      <main className={CORPO_TELA}>
        <div className="flex flex-col gap-2">
          <TituloTela>Administração</TituloTela>
          <p className="text-sm text-texto-suave">Convide mentores e defina quem acompanha cada startup.</p>
        </div>
        <section className="grid gap-4 rounded-card border border-borda bg-superficie p-5">
          <h2 className="text-lg font-semibold">Mentores</h2>
          <FormularioConvite emailConfigurado={emailConfigurado} convidar={acoes.convidar} concluidas={concluidas} aoConcluir={aoConcluir} />
          {convites.length > 0 && (
            <>
              <h3 className="font-semibold">Convites</h3>
              <ul>
                {convites.map((convite) => (
                  <LinhaConvite
                    key={convite.id}
                    convite={convite}
                    emailConfigurado={emailConfigurado}
                    acoes={acoes}
                    concluidas={concluidas}
                    aoConcluir={aoConcluir}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      </main>
    </>
  )
}

type PropsComuns = { emailConfigurado: boolean; concluidas: Concluidas; aoConcluir: (email: string) => void }

function FormularioConvite({ emailConfigurado, convidar, concluidas, aoConcluir }: PropsComuns & Pick<AcoesAdministracao, "convidar">) {
  const [email, setEmail] = useState("")
  const campo = useRef<HTMLInputElement>(null)
  const envio = useMutation({
    mutationFn: async (digitado: string) => {
      const lido = emailValido.safeParse(digitado)
      if (!lido.success) throw new RecusaError(FORMATO)
      await convidar(lido.data)
    },
    networkMode: "always",
    onSuccess: (_, enviado) => {
      aoConcluir(normalizar(enviado))
      // O que foi digitado durante o envio fica.
      setEmail((atual) => (atual === enviado ? "" : atual))
    },
    onError: () => campo.current?.focus(),
  })
  const erro = erroVigente(envio, normalizar(envio.variables ?? ""), concluidas)
  const inativo = envio.isPending || !emailConfigurado

  // O botão inativo continua a receber foco, e por isso o Enter no campo ainda envia o formulário.
  function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!inativo) envio.mutate(email)
  }

  return (
    <form noValidate onSubmit={enviar} className="flex flex-col gap-2">
      <label htmlFor="mentor" className="text-sm font-medium">
        E-mail do mentor
      </label>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <input
          ref={campo}
          id="mentor"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={erro?.message === FORMATO}
          aria-describedby="mentor-aviso"
          className={`${estiloControle} sm:max-w-[360px]`}
        />
        {/* Junto do campo no celular; nas telas largas, na linha de baixo. */}
        <div id="mentor-aviso" className="w-full text-sm empty:hidden sm:order-last">
          {!emailConfigurado && <p>O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso.</p>}
          <AvisoFalha erro={erro} acao="enviar o convite" />
        </div>
        <Button type="submit" className="min-h-11 aria-disabled:opacity-50" disabled={inativo} focusableWhenDisabled>
          Convidar mentor
        </Button>
      </div>
      {/* Vazia, continua na árvore de acessibilidade; a margem desfaz só o espaço entre os blocos. */}
      <p role="status" className="text-sm empty:-mt-2">
        {envio.isSuccess && ENVIADO}
      </p>
    </form>
  )
}

function detalhe({ situacao, validoAte, encerradoEm }: Convite) {
  const { data } = SITUACOES[situacao]
  return data ? `${data} ${formatarDataExtenso(new Date(encerradoEm ?? validoAte))}` : NAO_SAIU
}

function LinhaConvite({ convite, emailConfigurado, acoes, concluidas, aoConcluir }: PropsComuns & { convite: Convite; acoes: AcoesAdministracao }) {
  const { id, email, situacao } = convite
  const { texto, tom, reenvia, cancela } = SITUACOES[situacao]
  const resumo = useRef<HTMLDivElement>(null)
  // Com valor, é o botão que abriu a confirmação.
  const [cancelando, setCancelando] = useState<HTMLElement>()
  const reenvio = useMutation({ mutationFn: () => acoes.reenviar(id), networkMode: "always", onSuccess: concluir })
  const erro = erroVigente(reenvio, email ?? "", concluidas)

  // A releitura depois de uma recusa pode retirar o botão que tinha o foco.
  useEffect(() => {
    if (reenvio.isError && !reenvia && document.activeElement === document.body) resumo.current?.focus()
  }, [reenvio.isError, reenvia])

  function concluir() {
    if (email) aoConcluir(email)
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda py-3">
      <div ref={resumo} tabIndex={-1} className="min-w-0 flex-[1_1_220px] text-sm wrap-anywhere">
        <strong className="text-base">{email ?? "E-mail apagado"}</strong>
        <AvisoFalha erro={erro} acao="concluir" />
        {/* Enquanto há o que tentar de novo, a falha ocupa o lugar do detalhe. */}
        {(!erro || !reenvia) && <p className="text-texto-suave">{detalhe(convite)}</p>}
        <p role="status">{reenvio.isSuccess && situacao === "pendente" && ENVIADO}</p>
      </div>
      <Etiqueta tom={tom}>
        {situacao === "aceito" && <Check size={12} weight="bold" aria-hidden />}
        {texto}
      </Etiqueta>
      {email && reenvia && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="min-h-11 aria-disabled:opacity-50"
            aria-label={`Reenviar: ${email}`}
            disabled={reenvio.isPending || !emailConfigurado}
            focusableWhenDisabled
            onClick={() => reenvio.mutate()}
          >
            Reenviar
          </Button>
          {cancela && (
            <Button variant="outline" className="min-h-11" aria-label={`Cancelar: ${email}`} onClick={(e) => setCancelando(e.currentTarget)}>
              Cancelar
            </Button>
          )}
        </div>
      )}
      {cancelando && (
        <Confirmacao
          titulo={`Cancelar o convite de ${email}?`}
          efeito="O link enviado deixa de valer."
          acao="Cancelar convite"
          confirmar={() => acoes.cancelar(id).then(concluir)}
          origem={cancelando}
          destino={resumo}
          aoFechar={() => setCancelando(undefined)}
        />
      )}
    </li>
  )
}
