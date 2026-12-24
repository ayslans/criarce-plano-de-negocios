import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import { SessaoExpiradaError } from "@/lib/api"

export function AvisoFalha({ erro }: { erro: Error | null }) {
  if (!erro) return null
  return (
    <p role="alert" className="text-sm text-negativo">
      {erro instanceof SessaoExpiradaError ? (
        <>
          Sua sessão expirou. Entre de novo em outra aba e tente novamente aqui. <LinkEntrarEmOutraAba />
        </>
      ) : (
        "Não foi possível salvar. Confira a conexão e tente novamente."
      )}
    </p>
  )
}
