import Link from "next/link"
import { LinkEntrarEmOutraAba } from "@/features/plano/components/LinkEntrarEmOutraAba"
import type { Pendencia } from "@/stores/pendencias"

export function AvisoPendencias({ pendencia: { href, em }, entrarEm }: { pendencia: Omit<Pendencia, "nome">; entrarEm?: string }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-xl border border-borda bg-superficie px-4 py-3 text-sm">
      <p className="text-negativo">Sua sessão expirou e há alterações não salvas. Entre de novo em outra aba e volte ao {em} para salvar.</p>
      <LinkEntrarEmOutraAba href={entrarEm} />
      {/* Sem prefetch: sem sessão, o Next guardaria o redirecionamento do proxy e o reusaria depois do login. */}
      <Link href={href} prefetch={false} className="font-semibold underline underline-offset-4">
        Voltar ao {em}
      </Link>
    </div>
  )
}
