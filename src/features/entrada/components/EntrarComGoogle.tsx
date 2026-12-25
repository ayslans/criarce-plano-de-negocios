"use client"

import { GoogleLogo } from "@phosphor-icons/react/dist/ssr"
import { buttonVariants } from "@/components/ui/button"
import { estiloBotao } from "@/features/entrada/components/estilos"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { usePlanStore } from "@/stores/usePlanStore"

// Map, e não objeto: ?erro=toString não pode achar nada.
const MENSAGENS = new Map([
  ["cancelado", "Login cancelado."],
  ["tente-novamente", "Não foi possível entrar. Tente novamente."],
  ["email", "Confirme o e-mail da sua conta Google antes de entrar."],
  ["conta", "Este e-mail já está ligado a outra conta Google. Fale com a equipe do CriarCE."],
])

/** Tela de onde a pessoa entra. A API só aceita estes valores, e a conta de mentor vem do convite, nunca daqui. */
export type Destino = "mentor" | "convite"

export function EntrarComGoogle({ erro, destino }: { erro?: string; destino?: Destino }) {
  const endereco = destino ? `/auth/google?destino=${destino}` : "/auth/google"
  const mensagem = erro && MENSAGENS.get(erro)
  // No servidor e na hidratação o Zustand usa o estado inicial (sem pendências): o HTML não diverge.
  const planoPendente = usePlanStore((s) => (s.dirty.size > 0 ? s.plano?.id : undefined))
  // Com texto não salvo na store, navegar nesta aba o apagaria.
  const outraAba = planoPendente ? { target: "_blank", rel: "noopener" } : {}
  return (
    <div className="flex flex-col gap-4">
      {mensagem && (
        <p role="alert" className="text-sm text-negativo">
          {mensagem}
        </p>
      )}
      {planoPendente && <AvisoPendencias planoId={planoPendente} entrarEm={endereco} />}
      {/* <a>, e não Link: o Next não pode pré-carregar a rota que inicia o login. */}
      <a href={endereco} {...outraAba} className={buttonVariants({ size: "lg", variant: "outline", className: estiloBotao })}>
        <GoogleLogo weight="bold" aria-hidden="true" />
        Entrar com Google
      </a>
    </div>
  )
}
