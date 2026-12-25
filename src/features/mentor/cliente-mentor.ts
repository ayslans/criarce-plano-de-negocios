import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, RecusaError } from "@/lib/api"

export type StartupDoMentor = { id: string; nome: string; documentos: { tipo: "plano"; situacao: "nao-iniciado" | "em-preenchimento" }[] }

const URL_STARTUPS = "/api/mentor/startups"

export async function lerStartups(): Promise<StartupDoMentor[]> {
  const resposta = await fetchApi(URL_STARTUPS)
  if (resposta.status === 403) throw new RecusaError("Sem acesso às startups")
  return (await lerResposta<{ startups: StartupDoMentor[] }>(URL_STARTUPS, resposta)).startups
}
