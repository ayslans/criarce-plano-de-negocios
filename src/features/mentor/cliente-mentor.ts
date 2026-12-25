import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"

export type StartupDoMentor = { id: string; nome: string; documentos: { tipo: "plano"; situacao: "nao-iniciado" | "em-preenchimento" }[] }

const URL_STARTUPS = "/api/mentor/startups"

/** `null`: a pessoa já não alcança a lista. É uma resposta, e não uma falha, para tomar na hora o lugar do que foi lido antes. */
export async function lerStartups(): Promise<StartupDoMentor[] | null> {
  const resposta = await fetchApi(URL_STARTUPS)
  if (resposta.status === 403) return null
  return (await lerResposta<{ startups: StartupDoMentor[] }>(URL_STARTUPS, resposta)).startups
}
