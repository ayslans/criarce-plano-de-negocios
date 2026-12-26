"use client"

import { SignOut } from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { pedirSaida } from "@/features/conta/cliente-conta"
import { descartarRascunhos, haRascunho } from "@/features/mentor/rascunhos"
import { irParaEntrada, modoDemo } from "@/features/plano/cliente-planos"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { RascunhoInvalidoError, salvarPendentes } from "@/features/plano/hooks"
import { sair as sairDoPrototipo } from "@/features/prototipo/store"
import { SessaoExpiradaError } from "@/lib/api"
import { lerPendencias } from "@/stores/pendencias"
import { descartarListas } from "@/stores/useListasStore"
import { usePlanStore } from "@/stores/usePlanStore"
import { descartarTextos } from "@/stores/useTextosStore"

const estilo = "size-11 px-0 sm:size-auto sm:min-h-11 sm:px-4"

const Conteudo = () => (
  <>
    <SignOut size={18} aria-hidden />
    <span className="hidden sm:inline">Sair</span>
  </>
)

function mensagemDeFalha(erro: unknown): ReactNode {
  if (erro instanceof RascunhoInvalidoError) return "Corrija os campos destacados antes de sair."
  if (!(erro instanceof SessaoExpiradaError)) {
    const nomes = lerPendencias().map(({ nome }) => nome)
    return `Não foi possível salvar suas alterações em ${new Intl.ListFormat("pt-BR").format(nomes)}. Você continua conectado.`
  }
  return (
    <>
      Sua sessão expirou. Entre de novo em outra aba e tente sair outra vez para salvar suas alterações. <LinkEntrarEmOutraAba />
    </>
  )
}

export function BotaoSair() {
  const queryClient = useQueryClient()
  const [saindo, setSaindo] = useState(false)
  const [erro, setErro] = useState<ReactNode>()

  // A demonstração não tem sessão: sair só volta para a tela de entrada.
  if (modoDemo)
    return (
      <Link href="/entrar" onClick={sairDoPrototipo} aria-label="Sair" className={buttonVariants({ variant: "outline", className: estilo })}>
        <Conteudo />
      </Link>
    )

  const falhar = (mensagem: ReactNode) => {
    setErro(mensagem)
    setSaindo(false)
  }

  const comSaida = (mensagem: ReactNode, acao: string) => (
    <>
      {mensagem}
      <Button variant="outline" className="mt-3 min-h-11 w-full" onClick={descartarESair}>
        {acao}
      </Button>
    </>
  )

  async function sair() {
    if (haRascunho()) return falhar(comSaida("Há um parecer que ainda não foi enviado. Ao sair, o texto é descartado.", "Sair sem enviar"))
    setSaindo(true)
    setErro(undefined)
    // Grava antes de encerrar: depois do logout a API recusa o texto ainda pendente.
    try {
      await salvarPendentes(queryClient)
    } catch (falha) {
      return falhar(comSaida(mensagemDeFalha(falha), "Sair sem salvar"))
    }
    if (await encerrarSessao()) irParaEntrada()
  }

  async function descartarESair() {
    setSaindo(true)
    setErro(undefined)
    if (!(await encerrarSessao())) return
    // Sem pendências o beforeunload não pede uma segunda confirmação.
    usePlanStore.setState({ dirty: new Set(), guardados: {}, rascunhoInvalido: false })
    descartarTextos()
    descartarListas()
    descartarRascunhos()
    irParaEntrada()
  }

  async function encerrarSessao(): Promise<boolean> {
    const saiu = await pedirSaida()
    if (!saiu) falhar("Não foi possível sair. Tente novamente.")
    return saiu
  }

  return (
    <div className="relative">
      <Button variant="outline" aria-label="Sair" className={estilo} onClick={sair} disabled={saindo}>
        <Conteudo />
      </Button>
      {erro && (
        <p role="alert" className="absolute top-full right-0 mt-2 w-64 rounded-xl border border-borda bg-superficie p-3 text-sm text-negativo shadow-lg">
          {erro}
        </p>
      )}
    </div>
  )
}
