"use client"

import { Eye, EyeSlash } from "@phosphor-icons/react"
import { useState, type ComponentProps } from "react"
import { estiloCampo, estiloRotulo } from "@/features/entrada/components/estilos"

export function CampoSenha({ rotulo, ...campo }: { rotulo: string; id: string } & ComponentProps<"input">) {
  const [visivel, setVisivel] = useState(false)
  const Icone = visivel ? EyeSlash : Eye
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={campo.id} className={estiloRotulo}>
        {rotulo}
      </label>
      <div className="relative">
        <input name="senha" type={visivel ? "text" : "password"} className={`${estiloCampo} pr-12`} {...campo} />
        <button
          type="button"
          aria-label="Mostrar senha"
          aria-pressed={visivel}
          onClick={() => setVisivel(!visivel)}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-white/75 hover:text-white focus-visible:outline-2 focus-visible:outline-destaque"
        >
          <Icone size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}