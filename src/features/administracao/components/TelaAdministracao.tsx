"use client"

import { Check } from "@phosphor-icons/react"
import { useMutation } from "@tanstack/react-query"
import { useRef, useState, type ComponentProps, type FormEvent } from "react"
import { z } from "zod"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { TituloTela } from "@/components/layout/TituloTela"
import { estiloControle } from "@/components/shared/CampoFormulario"
import { Confirmacao } from "@/components/shared/Confirmacao"
import { Button } from "@/components/ui/button"
import { Etiqueta } from "@/components/ui/etiqueta"
import { NAO_SAIU, type AcoesAdministracao, type Convite, type DadosAdministracao, type SituacaoConvite } from "@/features/administracao/tipos"
import { AvisoFalha } from "@/features/jornada/components/AvisoFalha"
import { RecusaError } from "@/lib/api"
import { formatarDataExtenso } from "@/lib/formatters"

type Props = { dados: DadosAdministracao; acoes: AcoesAdministracao }

const ENVIADO = "Convite enviado."

// A mesma validação de `Email`, na API.
const emailValido = z.string().trim().pipe(z.email().max(255))

type Situacao = { texto: string; tom: ComponentProps<typeof Etiqueta>["tom"]; reenvia?: boolean; cancela?: boolean }
const SITUACOES: Record<SituacaoConvite, Situacao> = {
  pendente: { texto: "Pendente", tom: "info", reenvia: true, cancela: true },
  "nao-enviado": { texto: "Não enviado", tom: "alerta", reenvia: true, cancela: true },
  vencido: { texto: "Vencido", tom: "neutro", reenvia: true },
  cancelado: { texto: "Cancelado", tom: "neutro" },
  aceito: { texto: "Aceito", tom: "aceito" },
}

export function TelaAdministracao({ dados: { convites, emailConfigurado }, acoes }: Props) {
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
          <FormularioConvite emailConfigurado={emailConfigurado} convidar={acoes.convidar} />
          {convites.length > 0 && (
            <>
              <h3 className="font-semibold">Convites</h3>
              <ul>
                {convites.map((convite) => (
                  <LinhaConvite key={convite.id} convite={convite} emailConfigurado={emailConfigurado} acoes={acoes} />
                ))}
              </ul>
            </>
          )}
        </section>
      </main>
    </>
  )
}

function FormularioConvite({ emailConfigurado, convidar }: Pick<DadosAdministracao, "emailConfigurado"> & Pick<AcoesAdministracao, "convidar">) {
  const [email, setEmail] = useState("")
  const campo = useRef<HTMLInputElement>(null)
  const envio = useMutation({
    mutationFn: async (digitado: string) => {
      const lido = emailValido.safeParse(digitado)
      if (!lido.success) throw new RecusaError("Informe um e-mail válido.")
      await convidar(lido.data)
    },
    networkMode: "always",
    // O que foi digitado durante o envio fica.
    onSuccess: (_, enviado) => setEmail((atual) => (atual === enviado ? "" : atual)),
    onError: () => campo.current?.focus(),
  })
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
          aria-invalid={envio.isError}
          aria-describedby="mentor-aviso"
          className={`${estiloControle} sm:max-w-[360px]`}
        />
        {/* Junto do campo no celular; nas telas largas, na linha de baixo. */}
        <div id="mentor-aviso" className="w-full text-sm empty:hidden sm:order-last">
          {!emailConfigurado && <p>O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso.</p>}
          <AvisoFalha erro={envio.error} acao="enviar o convite" />
        </div>
        <Button type="submit" className="min-h-11 aria-disabled:opacity-50" disabled={inativo} focusableWhenDisabled>
          Convidar mentor
        </Button>
      </div>
      <p role="status" className="text-sm empty:hidden">
        {envio.isSuccess && ENVIADO}
      </p>
    </form>
  )
}

function detalhe({ situacao, validoAte }: Convite): string | undefined {
  if (situacao === "nao-enviado") return NAO_SAIU
  if (situacao === "pendente") return `Válido até ${formatarDataExtenso(new Date(validoAte))}`
  if (situacao === "vencido") return `Valeu até ${formatarDataExtenso(new Date(validoAte))}`
}

type PropsLinha = { convite: Convite; emailConfigurado: boolean; acoes: AcoesAdministracao }

function LinhaConvite({ convite, emailConfigurado, acoes }: PropsLinha) {
  const { id, email, situacao } = convite
  const { texto, tom, reenvia, cancela } = SITUACOES[situacao]
  const resumo = useRef<HTMLDivElement>(null)
  // Com valor, é o botão que abriu a confirmação.
  const [cancelando, setCancelando] = useState<HTMLElement>()
  const reenvio = useMutation({ mutationFn: () => acoes.reenviar(id), networkMode: "always" })

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-borda py-3">
      <div ref={resumo} tabIndex={-1} className="min-w-0 flex-[1_1_220px] text-sm wrap-anywhere">
        <strong className="text-base">{email ?? "E-mail apagado"}</strong>
        {/* Uma mensagem por vez: a falha ocupa o lugar do detalhe. */}
        {reenvio.error && reenvia ? <AvisoFalha erro={reenvio.error} acao="enviar o convite" /> : <p className="text-texto-suave empty:hidden">{detalhe(convite)}</p>}
        <p role="status" className="empty:hidden">
          {reenvio.isSuccess && situacao === "pendente" && ENVIADO}
        </p>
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
          confirmar={() => acoes.cancelar(id)}
          origem={cancelando}
          destino={resumo}
          aoFechar={() => setCancelando(undefined)}
        />
      )}
    </li>
  )
}
