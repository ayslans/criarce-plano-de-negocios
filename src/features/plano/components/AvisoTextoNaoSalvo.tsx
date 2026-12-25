"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Link from "next/link"
import { useShallow } from "zustand/react/shallow"
import { buttonVariants } from "@/components/ui/button"
import { resumoDoPlano } from "@/features/plano/secoes-salvaveis"
import { planosPorSalvar, usePlanStore } from "@/stores/usePlanStore"

/** Em "Meus documentos": planos cujo texto só existe nesta aba. */
export function AvisoTextoNaoSalvo() {
  // Ao sair da tela o plano é gravado: só há o que avisar se o envio falhar ou se houver uma escolha a fazer.
  const planos = usePlanStore(
    useShallow((s) =>
      planosPorSalvar(s)
        .filter(({ estadoSalvamento, conflitos }) => estadoSalvamento === "erro" || Object.keys(conflitos).length > 0)
        .map(({ plano }) => plano),
    ),
  )

  return (
    // Sempre na página, para o leitor de tela anunciar o que chega depois. Vazia, sai do fluxo sem deixar espaço.
    <div role="status" className="empty:sr-only">
      {planos.length > 0 && (
        <ul className="flex flex-col gap-3 rounded-card border border-borda bg-superficie p-4 text-sm">
          {planos.map(resumoDoPlano).map(({ id, nome }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-3">
              <p id={`nao-salvo-${id}`} className="flex min-w-0 items-start gap-2">
                <WarningCircle size={20} weight="duotone" aria-hidden className="shrink-0 text-negativo" />
                <span className="min-w-0 wrap-anywhere">{nome} tem texto que ainda não foi salvo.</span>
              </p>
              {/* Sem prefetch: com a sessão expirada, o Next guardaria o redirecionamento do proxy. */}
              <Link href={`/planos/${id}/capa`} prefetch={false} aria-describedby={`nao-salvo-${id}`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
                Abrir o plano
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
