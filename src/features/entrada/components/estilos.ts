import { cn } from "@/lib/utils"

// A entrada é sempre preta (estilo do portfólio). TelaEntrada força os tokens do tema escuro com a classe "dark".
export const estiloCampo = cn(
  "min-h-11 w-full rounded-xl border border-white/20 bg-black px-4 py-2.5 text-base text-white",
  "transition-colors duration-150 ease-padrao hover:border-white/40",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destaque",
  "aria-invalid:border-negativo",
)
export const estiloCartao = "entrar-cascata rounded-2xl border border-white/15 bg-white/5 p-6"
export const estiloTitulo = "text-lg font-semibold"
export const estiloLink = "flex min-h-11 items-center justify-center text-sm font-semibold underline decoration-azul-logo underline-offset-4"
export const estiloRotulo = "text-sm font-semibold text-white"
export const estiloErro = "text-sm text-negativo"
export const estiloBotao = "min-h-12 w-full border-white/70 text-white hover:border-acao-hover hover:bg-acao-hover hover:text-black"
