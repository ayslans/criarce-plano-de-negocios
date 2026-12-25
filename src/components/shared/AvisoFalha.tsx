import Link from "next/link"
import type { ReactNode } from "react"
import { TextoNaoSalvoError } from "@/features/plano/cliente-planos"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"

function mensagem(erro: Error, acao: string): ReactNode {
  if (erro instanceof TextoNaoSalvoError)
    return (
      <>
        {erro.message}{" "}
        <Link href={`/planos/${erro.planoId}/capa`} prefetch={false} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Abrir o plano
        </Link>
      </>
    )
  if (erro instanceof RecusaError) return erro.message
  if (!(erro instanceof SessaoExpiradaError)) return `Não foi possível ${acao}. Confira a conexão e tente novamente.`
  return (
    <>
      Sua sessão expirou. Entre de novo em outra aba e tente novamente aqui. <LinkEntrarEmOutraAba />
    </>
  )
}

/** `acao` completa "Não foi possível", nas falhas sem texto da API, como a de rede. */
export function AvisoFalha({ erro, acao = "salvar" }: { erro: Error | null; acao?: string }) {
  if (!erro) return null
  return (
    <p role="alert" className="text-sm text-negativo">
      {mensagem(erro, acao)}
    </p>
  )
}
