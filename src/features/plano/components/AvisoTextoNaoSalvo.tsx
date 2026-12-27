"use client"

import { WarningCircle } from "@phosphor-icons/react"
import Link from "next/link"
import { useShallow } from "zustand/react/shallow"
import { buttonVariants } from "@/components/ui/button"
import { doPlano, doTexto } from "@/stores/pendencias"
import { planosPorSalvar, usePlanStore } from "@/stores/usePlanStore"
import { textosPorSalvar, useTextosStore } from "@/stores/useTextosStore"

/** Em "Meus documentos": planos e documentos cujo texto só existe nesta aba. */
export function AvisoTextoNaoSalvo() {
  // Ao sair da tela o texto é gravado: só há o que avisar se o envio falhar ou se houver uma escolha a fazer.
  const planos = usePlanStore(
    useShallow((s) =>
      planosPorSalvar(s)
        .filter(({ estadoSalvamento, conflitos }) => estadoSalvamento === "erro" || Object.keys(conflitos).length > 0)
        .map(({ plano }) => plano),
    ),
  )
  const tipos = useTextosStore(
    useShallow((s) => [
      ...new Set(
        textosPorSalvar(s)
          .filter(({ tipo, campo }) => s.textos[tipo]![campo].estado === "erro" || s.textos[tipo]![campo].conflito)
          .map(({ tipo }) => tipo),
      ),
    ]),
  )
  const pendencias = [...planos.map(doPlano), ...tipos.map(doTexto)]

  return (
    // Sempre na página, para o leitor de tela anunciar o que chega depois. Vazia, sai do fluxo sem deixar espaço.
    <div role="status" className="empty:sr-only">
      {pendencias.length > 0 && (
        <ul className="flex flex-col gap-3 rounded-card border border-borda bg-superficie p-4 text-sm">
          {pendencias.map(({ nome, href, em }) => (
            <li key={href} className="flex flex-wrap items-center justify-between gap-3">
              <p id={`nao-salvo-${href}`} className="flex min-w-0 items-start gap-2">
                <WarningCircle size={20} weight="duotone" aria-hidden className="shrink-0 text-negativo" />
                <span className="min-w-0 wrap-anywhere">{nome} tem texto que ainda não foi salvo.</span>
              </p>
              {/* Sem prefetch: com a sessão expirada, o Next guardaria o redirecionamento do proxy. */}
              <Link href={href} prefetch={false} aria-describedby={`nao-salvo-${href}`} className={buttonVariants({ variant: "outline", className: "min-h-11" })}>
                Abrir o {em}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
