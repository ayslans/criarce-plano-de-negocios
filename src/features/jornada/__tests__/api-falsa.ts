import { vi } from "vitest"
import type { Jornada, LeituraJornada } from "@/features/jornada/tipos"

export const resposta = (status: number, corpo: unknown = {}) => ({ ok: status < 400, status, json: async () => corpo })

/** Guarda o que o servidor tem gravado; cada teste troca o que precisar. */
export const servidor: LeituraJornada = { jornada: null, nomeSugerido: null, equipe: null }

export const jornada: Jornada = {
  perfil: { nome: "Marina Lopes", startup: "Horta Viva", papel: "Fundadora", cidade: "Sobral", telefone: "", maiorDeIdade: true },
  trilha: null,
}

export const atender = async (url: string, init?: RequestInit) => {
  if (url !== "/api/jornada") throw new Error(`Pedido inesperado: ${url}`)
  if (init?.method === "PUT") servidor.jornada = JSON.parse(init.body as string) as Jornada
  return resposta(200, init?.method === "PUT" ? servidor.jornada : { ...servidor })
}

export const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<ReturnType<typeof resposta>>>(atender)

export const enviados = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(init!.body as string) as Jornada)
