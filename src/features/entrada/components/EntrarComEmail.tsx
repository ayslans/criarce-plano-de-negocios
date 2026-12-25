"use client"

import { EnvelopeSimple, SignIn } from "@phosphor-icons/react"
import { useRouter } from "next/navigation"
import { useState, type FormEvent, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { irParaDestino } from "@/features/conta/cliente-conta"
import { CampoSenha } from "@/features/entrada/components/CampoSenha"
import type { Destino } from "@/features/entrada/components/EntrarComGoogle"
import { estiloBotao, estiloCampo, estiloErro, estiloRotulo } from "@/features/entrada/components/estilos"
import { planoPorSalvar, usePlanStore } from "@/stores/usePlanStore"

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

// Entrar com a senha; informar o e-mail para receber o código; digitar o código.
type Tela = "senha" | "pedir" | "codigo"

export function EntrarComEmail({ destino }: { destino?: Destino }) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [tela, setTela] = useState<Tela>("senha")
  // O código serve para entrar uma vez ou, com `novaSenha`, para criar ou trocar a senha.
  const [novaSenha, setNovaSenha] = useState(false)
  // Ao trocar de tela, o foco vai para o primeiro campo; ao abrir a página, não.
  const [trocou, setTrocou] = useState(false)
  const [erro, setErro] = useState<string>()
  const [aviso, setAviso] = useState<string>()
  const [enviando, setEnviando] = useState(false)

  function irPara(proxima: Tela, comNovaSenha = novaSenha) {
    setTela(proxima)
    setNovaSenha(comNovaSenha)
    setTrocou(true)
    setErro(undefined)
    setAviso(undefined)
  }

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
    irPara("codigo")
    setAviso(`Enviamos um código de 6 números para ${email.trim()}. Ele vale por 10 minutos.`)
  }

  async function entrar(url: string, dados: Record<string, string>) {
    if (!(await pedir(url, { email, ...dados }))) return
    // Com texto não salvo na store, a navegação completa o apagaria.
    const planoPendente = planoPorSalvar(usePlanStore.getState())
    if (planoPendente) return router.push(`/planos/${planoPendente}/capa`)
    // Inativo até a página sair: outro clique repetiria um código que já foi usado.
    setEnviando(true)
    // O convite é consultado de novo na página recarregada, já com a sessão.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (destino === "convite") return window.location.assign("/convite")
    await irParaDestino()
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (tela === "pedir") return void enviarCodigo()
    const dados = Object.fromEntries(new FormData(evento.currentTarget)) as Record<string, string>
    void entrar(tela === "senha" ? "/auth/senha" : "/auth/email/verificar", dados)
  }

  const invalido = { "aria-invalid": Boolean(erro), "aria-describedby": erro ? "entrar-email-erro" : undefined }
  const atalho = (texto: string, aoClicar: () => void): ReactNode => (
    <button type="button" disabled={enviando} onClick={aoClicar} className="min-h-11 underline underline-offset-4">
      {texto}
    </button>
  )
  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
      <p role="status" className="text-sm text-white/75 empty:hidden">
        {aviso}
      </p>
      {/* key: o campo é recriado a cada tela, e o autoFocus volta a valer. */}
      {tela !== "codigo" && (
        <div key={`email-${tela}`} className="flex flex-col gap-1.5">
          <label htmlFor="email" className={estiloRotulo}>
            E-mail
          </label>
          <input id="email" type="email" autoComplete="username" autoFocus={trocou} value={email} onChange={(e) => setEmail(e.target.value)} className={estiloCampo} {...invalido} />
          {tela === "pedir" && (
            <p className="text-sm text-white/75">
              {novaSenha ? "Enviaremos um código para confirmar o e-mail. Depois você escolhe a senha." : "Enviaremos um código para você entrar sem senha."}
            </p>
          )}
        </div>
      )}
      {tela === "codigo" && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="codigo" className={estiloRotulo}>
            Código de 6 números
          </label>
          <input id="codigo" name="codigo" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus className={estiloCampo} {...invalido} />
        </div>
      )}
      {tela === "senha" && <CampoSenha id="senha" rotulo="Senha" autoComplete="current-password" {...invalido} />}
      {tela === "codigo" && novaSenha && (
        <>
          {/* Para o gerenciador de senhas saber de qual conta é a senha nova. */}
          <input type="email" autoComplete="username" value={email} readOnly hidden />
          <CampoSenha id="nova-senha" rotulo="Nova senha (mínimo de 8 caracteres)" autoComplete="new-password" {...invalido} />
        </>
      )}
      {erro && (
        <p id="entrar-email-erro" role="alert" className={estiloErro}>
          {erro}
        </p>
      )}
      <Button type="submit" size="lg" variant="outline" disabled={enviando} className={estiloBotao}>
        {tela === "pedir" ? <EnvelopeSimple weight="bold" aria-hidden="true" /> : <SignIn weight="bold" aria-hidden="true" />}
        {tela === "pedir" ? "Receber código" : tela === "codigo" && novaSenha ? "Salvar e entrar" : "Entrar"}
      </Button>
      <div className="flex flex-wrap justify-between gap-x-4 text-sm font-semibold">
        {tela === "senha" && atalho("Criar ou trocar senha", () => irPara("pedir", true))}
        {tela === "senha" && atalho("Entrar com código", () => irPara("pedir", false))}
        {tela === "pedir" && atalho("Voltar", () => irPara("senha"))}
        {tela === "codigo" && atalho("Enviar outro código", enviarCodigo)}
        {tela === "codigo" && atalho("Usar outro e-mail", () => irPara("pedir"))}
      </div>
    </form>
  )
}