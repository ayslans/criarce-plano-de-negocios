"use client"

import { SignOut } from "@phosphor-icons/react"
import { useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { irParaEntrada, modoDemo, SessaoExpiradaError } from "@/features/plano/cliente-planos"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { RascunhoInvalidoError, salvarPendentes } from "@/features/plano/hooks"

const estilo = "size-11 px-0 sm:size-auto sm:min-h-10 sm:px-4"

const Conteudo = () => (
  <>
    <SignOut size={18} aria-hidden />
    <span className="hidden sm:inline">Sair</span>
  </>
)

function mensagemDeFalha(erro: unknown): ReactNode {
  if (erro instanceof RascunhoInvalidoError) return "Corrija os campos destacados antes de sair."
  if (!(erro instanceof SessaoExpiradaError)) return "Não foi possível salvar suas alterações. Você continua conectado."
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
      <Link href="/entrar" aria-label="Sair" className={buttonVariants({ variant: "outline", className: estilo })}>
        <Conteudo />
      </Link>
    )

  const falhar = (mensagem: ReactNode) => {
    setErro(mensagem)
    setSaindo(false)
  }

  async function sair() {
    setSaindo(true)
    setErro(undefined)
    // Grava antes de encerrar: depois do logout a API recusa o texto ainda pendente.
    try {
      await salvarPendentes(queryClient)
    } catch (falha) {
      return falhar(mensagemDeFalha(falha))
    }
    const saiu = await fetch("/auth/logout", { method: "POST" }).then((r) => r.ok, () => false)
    if (!saiu) return falhar("Não foi possível sair. Tente novamente.")
    irParaEntrada()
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
