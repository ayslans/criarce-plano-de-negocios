"use client"

import { WarningCircle } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { get, useFormContext, type FieldValues } from "react-hook-form"
import { useSomenteLeitura } from "@/components/shared/contexto-rascunho"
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

/** Só para leitura: sem fundo e com contorno tracejado. O texto fica na cor plena. */
export const estiloLeitura =
  "disabled:border-dashed disabled:bg-transparent disabled:opacity-100 [&[readonly]]:border-dashed [&[readonly]]:bg-transparent"

/** Caixas e opções só para leitura: o navegador as apaga. O sinal é texto, porque o fundo não sai na impressão. */
export const estiloMarcaLeitura =
  "disabled:grid disabled:shrink-0 disabled:appearance-none disabled:place-content-center disabled:border disabled:border-dashed disabled:border-borda disabled:text-xs disabled:leading-none disabled:font-bold disabled:text-texto disabled:checked:before:content-['✓']"

/** A espessura marca o erro além da cor; o recuo menor mantém o texto no lugar. */
export const estiloInvalido = "aria-invalid:border-2 aria-invalid:border-negativo aria-invalid:px-[0.6875rem]"

export const TEXTO_VALOR_INVALIDO = "Informe um valor válido dentro do limite permitido."

export const MensagemErro = ({ id, children }: { id: string; children: ReactNode }) => (
  <p id={id} role="alert" className="flex items-start gap-1.5 text-left text-sm font-semibold text-negativo">
    <WarningCircle size={18} weight="bold" aria-hidden className="mt-px shrink-0" />
    <span className="min-w-0">{children}</span>
  </p>
)

export const estiloControle = cn(
  "min-h-11 w-full rounded-lg border border-borda bg-superficie-elevada px-3 py-2 text-base text-texto",
  "transition-colors duration-150 ease-padrao motion-reduce:transition-none",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco",
  estiloInvalido,
  estiloLeitura,
)

export function CampoFormulario({ nome, rotulo, ajuda, tipo = "linha", opcoes = [], semOpcaoVazia = false, rotuloOculto = false, tabIndex, list }: Props) {
  const { register, formState } = useFormContext<FieldValues>()
  const leitura = useSomenteLeitura()
  const id = `campo-${nome.replaceAll(".", "-")}`
  const erro = (get(formState.errors, nome) as { message?: string } | undefined)?.message
  const descricoes = [ajuda && `${id}-ajuda`, erro && `${id}-erro`].filter(Boolean).join(" ") || undefined
  const comum = { id, tabIndex, "aria-invalid": Boolean(erro), "aria-describedby": descricoes, className: estiloControle }

  const mensagem = erro && <MensagemErro id={`${id}-erro`}>{erro}</MensagemErro>

  // Na confirmação, o rótulo envolve a caixa: o alvo de toque é a linha inteira.
  if (tipo === "confirmacao")
    return (
      <div className="flex flex-col gap-1.5">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-texto">
          <input type="checkbox" id={id} tabIndex={tabIndex} aria-invalid={Boolean(erro)} aria-describedby={descricoes} className={cn("size-5 accent-acao", estiloMarcaLeitura)} {...register(nome)} disabled={leitura} />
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
      {/* Só para leitura, mostra o texto inteiro. */}
      {tipo === "area" && <textarea rows={3} {...comum} {...register(nome)} readOnly={leitura} className={cn(estiloControle, "[&[readonly]]:field-sizing-content [&[readonly]]:min-h-[5.625rem]")} />}
      {tipo === "linha" && <input type="text" list={leitura ? undefined : list} {...comum} {...register(nome)} readOnly={leitura} />}
      {tipo === "telefone" && <input type="tel" autoComplete="tel-national" {...comum} {...register(nome)} readOnly={leitura} />}
      {tipo === "data" && <input type="date" {...comum} {...register(nome)} readOnly={leitura} />}
      {tipo === "selecao" && (
        <select {...comum} {...register(nome, { setValueAs: (v: string) => (v === "" ? null : v) })} disabled={leitura}>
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
