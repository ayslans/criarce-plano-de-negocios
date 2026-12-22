"use client"

import { SignOut } from "@phosphor-icons/react"
import Link from "next/link"
import { useState } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { irParaEntrada, modoDemo } from "@/features/plano/cliente-planos"
import { salvarPendentes } from "@/features/plano/hooks"

const estilo = "size-11 px-0 sm:size-auto sm:min-h-10 sm:px-4"

const Conteudo = () => (
  <>
    <SignOut size={18} aria-hidden />
    <span className="hidden sm:inline">Sair</span>
  </>
)

export function BotaoSair() {
  const [saindo, setSaindo] = useState(false)
  const [erro, setErro] = useState<string>()

  // A demonstração não tem sessão: sair só volta para a tela de entrada.
  if (modoDemo)
    return (
      <Link href="/entrar" aria-label="Sair" className={buttonVariants({ variant: "outline", className: estilo })}>
        <Conteudo />
      </Link>
    )

  const falhar = (mensagem: string) => {
    setErro(mensagem)
    setSaindo(false)
  }

  async function sair() {
    setSaindo(true)
    setErro(undefined)
    // Grava antes de encerrar: depois do logout a API recusa o texto ainda pendente.
    try {
      await salvarPendentes()
    } catch {
      return falhar("Não foi possível salvar suas alterações. Você continua conectado.")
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
