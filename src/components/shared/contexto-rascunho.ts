import { createContext, useContext } from "react"
import type { Orientacao } from "@/components/shared/BotaoOrientacao"

const ContextoRascunho = createContext<() => void>(() => undefined)

export const ProvedorRascunho = ContextoRascunho.Provider

/** Permite que controles sem blur natural (adicionar/remover itens) gravem o rascunho da tela. */
export const useSalvarRascunho = () => useContext(ContextoRascunho)

const ContextoLeitura = createContext(false)

export const ProvedorLeitura = ContextoLeitura.Provider

/** Só para leitura: campos de texto usam `readOnly`, para o texto continuar selecionável, e os demais controles, `disabled`. */
export const useSomenteLeitura = () => useContext(ContextoLeitura)

const ContextoDica = createContext<{ orientacao: Orientacao; comIa: boolean } | null>(null)

export const ProvedorDica = ContextoDica.Provider

/** A seção da tela em que o Ivo dá a dica, reconhecida pela orientação. */
export const useDica = () => useContext(ContextoDica)
