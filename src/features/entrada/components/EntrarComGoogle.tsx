"use client"

import { GoogleLogo } from "@phosphor-icons/react/dist/ssr"
import { buttonVariants } from "@/components/ui/button"
import { AvisoPendencias } from "@/features/plano/components/AvisoPendencias"
import { usePlanStore } from "@/stores/usePlanStore"

// Map, e não objeto: ?erro=toString não pode achar nada.
const MENSAGENS = new Map([
  ["cancelado", "Login cancelado."],
  ["tente-novamente", "Não foi possível entrar. Tente novamente."],
  ["email", "Confirme o e-mail da sua conta Google antes de entrar."],
  ["conta", "Este e-mail já está ligado a outra conta Google. Fale com a equipe do CriarCE."],
])

export function EntrarComGoogle({ erro }: { erro?: string }) {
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
      {planoPendente && <AvisoPendencias planoId={planoPendente} entrarEm="/auth/google" />}
      {/* <a>, e não Link: o Next não pode pré-carregar a rota que inicia o login. */}
      <a href="/auth/google" {...outraAba} className={buttonVariants({ size: "lg", variant: "outline", className: "min-h-12 w-full border-white/70 text-white hover:border-acao-hover hover:bg-acao-hover hover:text-black" })}>
        <GoogleLogo weight="bold" aria-hidden="true" />
        Entrar com Google
      </a>
    </div>
  )
}
