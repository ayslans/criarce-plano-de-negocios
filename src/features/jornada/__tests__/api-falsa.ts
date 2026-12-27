import { vi } from "vitest"
import type { Avanco } from "@/features/jornada/avanco"
import { FASES } from "@/features/jornada/fases"
import type { Jornada, LeituraJornada } from "@/features/jornada/tipos"

export const resposta = (status: number, corpo: unknown = {}) => ({ ok: status < 400, status, json: async () => corpo })

/** Guarda o que o servidor tem gravado; cada teste troca o que precisar. */
export const servidor: LeituraJornada = { jornada: null, nomeSugerido: null, equipe: null }

/** As fases de `selos` estão concluídas. */
export const avancoCom = (proximo: Avanco["proximo"], selos: Record<number, string> = {}): Avanco => ({
  fases: FASES.map((_, i) => {
    const nome = selos[i + 1]
    return { numero: i + 1, concluidaEm: nome ? "2027-01-06T15:00:00Z" : null, selo: nome ? { nome, texto: `Conquista de ${nome}.` } : null }
  }),
  proximo,
})

export const avanco = { atual: avancoCom({ tipo: "comecar", fase: 2, documento: "plano", prazo: null }) }

export const jornada: Jornada = {
  perfil: { nome: "Marina Lopes", startup: "Horta Viva", papel: "Fundadora", cidade: "Sobral", telefone: "", maiorDeIdade: true },
  trilha: null,
}

export const atender = async (url: string, init?: RequestInit) => {
  if (url === "/api/jornada/avanco") return resposta(200, avanco.atual)
  if (url !== "/api/jornada") throw new Error(`Pedido inesperado: ${url}`)
  if (init?.method === "PUT") servidor.jornada = JSON.parse(init.body as string) as Jornada
  return resposta(200, init?.method === "PUT" ? servidor.jornada : { ...servidor })
}

export const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<ReturnType<typeof resposta>>>(atender)

export const enviados = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(init!.body as string) as Jornada)
