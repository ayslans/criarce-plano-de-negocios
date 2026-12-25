"use client"

import { get, useFormContext, type FieldValues } from "react-hook-form"
import { cn } from "@/lib/utils"

export type OpcaoCampo = { valor: string; rotulo: string }

export type CampoDef = {
  nome: string
  rotulo: string
  ajuda?: string
  tipo?: "linha" | "area" | "selecao" | "data" | "telefone" | "confirmacao"
  opcoes?: readonly OpcaoCampo[]
  /** Seleções obrigatórias (sem valor nulo no schema) não oferecem a opção em branco. */
  semOpcaoVazia?: boolean
  /** Id de um `<datalist>` com sugestões para o campo de texto. */
  list?: string
}

type Props = CampoDef & { rotuloOculto?: boolean; tabIndex?: number }

export const estiloControle = cn(
  "min-h-11 w-full rounded-lg border border-borda bg-superficie-elevada px-3 py-2 text-base text-texto",
  "transition-colors duration-150 ease-padrao motion-reduce:transition-none",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco",
  "aria-invalid:border-negativo",
)

export function CampoFormulario({ nome, rotulo, ajuda, tipo = "linha", opcoes = [], semOpcaoVazia = false, rotuloOculto = false, tabIndex, list }: Props) {
  const { register, formState } = useFormContext<FieldValues>()
  const id = `campo-${nome.replaceAll(".", "-")}`
  const erro = (get(formState.errors, nome) as { message?: string } | undefined)?.message
  const descricoes = [ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean).join(" ") || undefined
  const comum = { id, tabIndex, "aria-invalid": Boolean(erro), "aria-describedby": descricoes, className: estiloControle }

  const mensagem = erro && (
    <p id={`${id}-erro`} role="alert" className="text-sm text-negativo">
      {erro}
    </p>
  )

  // Na confirmação, o rótulo envolve a caixa: o alvo de toque é a linha inteira.
  if (tipo === "confirmacao")
    return (
      <div className="flex flex-col gap-1.5">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-texto">
          <input type="checkbox" id={id} tabIndex={tabIndex} aria-invalid={Boolean(erro)} aria-describedby={descricoes} className="size-5 accent-acao" {...register(nome)} />
          {rotulo}
        </label>
        {mensagem}
      </div>
    )

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={cn("text-sm font-medium text-texto", rotuloOculto && "sr-only")}>
        {rotulo}
      </label>
      {ajuda && (
        <p id={`${id}-ajuda`} className="text-sm text-texto-suave">
          {ajuda}
        </p>
      )}
      {tipo === "area" && <textarea rows={3} {...comum} {...register(nome)} />}
      {tipo === "linha" && <input type="text" list={list} {...comum} {...register(nome)} />}
      {tipo === "telefone" && <input type="tel" autoComplete="tel-national" {...comum} {...register(nome)} />}
      {tipo === "data" && <input type="date" {...comum} {...register(nome)} />}
      {tipo === "selecao" && (
        <select {...comum} {...register(nome, { setValueAs: (v: string) => (v === "" ? null : v) })}>
          {!semOpcaoVazia && <option value="">Selecione</option>}
          {opcoes.map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      )}
      {mensagem}
    </div>
  )
}
