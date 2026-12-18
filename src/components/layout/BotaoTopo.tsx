"use client"

import { ArrowUp } from "@phosphor-icons/react"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

/** Botão redondo azul do portfólio: aparece depois de 600 px de rolagem. */
export function BotaoTopo() {
  const [visivel, setVisivel] = useState(false)

  useEffect(() => {
    const atualizar = () => setVisivel(window.scrollY > 600)
    window.addEventListener("scroll", atualizar, { passive: true })
    return () => window.removeEventListener("scroll", atualizar)
  }, [])

  const subir = () => {
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.scrollTo({ top: 0, behavior: reduzido ? "auto" : "smooth" })
  }

  return (
    <button
      type="button"
      onClick={subir}
      aria-label="Voltar ao topo"
      tabIndex={visivel ? 0 : -1}
      aria-hidden={!visivel}
      className={cn(
        "fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 grid size-12 place-items-center rounded-full bg-destaque text-black shadow-lg lg:right-8 lg:bottom-8",
        "transition-[opacity,transform] duration-300 ease-padrao hover:-translate-y-1 print:hidden",
        visivel ? "opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <ArrowUp size={22} weight="bold" aria-hidden />
    </button>
  )
}
