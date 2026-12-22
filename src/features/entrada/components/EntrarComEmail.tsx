"use client"

import { EnvelopeSimple, SignIn } from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { estiloBotao, estiloCampo, estiloErro, estiloRotulo } from "@/features/entrada/components/estilos"
import { irParaPlanos } from "@/features/plano/cliente-planos"
import { usePlanStore } from "@/stores/usePlanStore"

const FALHA = "Não foi possível falar com o servidor. Tente novamente."

// Devolve a mensagem de erro, ou undefined quando deu certo.
async function postar(url: string, dados: Record<string, string>): Promise<string | undefined> {
  try {
    const resposta = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(dados) })
    return resposta.ok ? undefined : ((await resposta.json()).erro ?? FALHA)
  } catch {
    return FALHA
  }
}

export function EntrarComEmail() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [etapa, setEtapa] = useState<"email" | "codigo">("email")
  const [erro, setErro] = useState<string>()
  const [aviso, setAviso] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  async function pedir(url: string, dados: Record<string, string>): Promise<boolean> {
    setEnviando(true)
    setErro(undefined)
    setAviso(undefined)
    const falha = await postar(url, dados)
    setErro(falha)
    setEnviando(false)
    return !falha
  }

  async function enviarCodigo() {
    if (!(await pedir("/auth/email", { email }))) return
    setEtapa("codigo")
    setAviso(`Enviamos um código de 6 números para ${email.trim()}. Ele vale por 10 minutos.`)
  }

  async function verificar(codigo: string) {
    if (!(await pedir("/auth/email/verificar", { email, codigo }))) return
    // Com texto não salvo na store, a navegação completa o apagaria.
    const { dirty, plano } = usePlanStore.getState()
    if (dirty.size > 0 && plano) return router.push(`/planos/${plano.id}/capa`)
    irParaPlanos()
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (etapa === "email") void enviarCodigo()
    else void verificar(String(new FormData(evento.currentTarget).get("codigo") ?? ""))
  }

  function trocarEmail() {
    setEtapa("email")
    setErro(undefined)
    setAviso(undefined)
  }

  const invalido = { "aria-invalid": Boolean(erro), "aria-describedby": erro ? "entrar-email-erro" : undefined }
  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <p role="status" className="text-sm text-white/75 empty:hidden">
        {aviso}
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={etapa} className={estiloRotulo}>
          {etapa === "email" ? "E-mail" : "Código de 6 números"}
        </label>
        {/* key: sem ela o React reaproveita o campo e o e-mail aparece no lugar do código. */}
        {etapa === "email" ? (
          <input key="email" id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={estiloCampo} {...invalido} />
        ) : (
          <input key="codigo" id="codigo" name="codigo" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus className={estiloCampo} {...invalido} />
        )}
        {erro && (
          <p id="entrar-email-erro" role="alert" className={estiloErro}>
            {erro}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" variant="outline" disabled={enviando} className={estiloBotao}>
        {etapa === "email" ? <EnvelopeSimple weight="bold" aria-hidden="true" /> : <SignIn weight="bold" aria-hidden="true" />}
        {etapa === "email" ? "Receber código" : "Entrar"}
      </Button>
      {etapa === "codigo" && (
        <div className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold">
          <button type="button" disabled={enviando} onClick={enviarCodigo} className="min-h-11 underline underline-offset-4">
            Enviar outro código
          </button>
          <button type="button" disabled={enviando} onClick={trocarEmail} className="min-h-11 underline underline-offset-4">
            Usar outro e-mail
          </button>
        </div>
      )}
    </form>
  )
}
