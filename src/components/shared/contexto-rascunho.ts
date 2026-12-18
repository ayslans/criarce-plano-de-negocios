import { createContext, useContext } from "react"

const ContextoRascunho = createContext<() => void>(() => undefined)

export const ProvedorRascunho = ContextoRascunho.Provider

/** Permite que controles sem blur natural (adicionar/remover itens) gravem o rascunho da tela. */
export const useSalvarRascunho = () => useContext(ContextoRascunho)
