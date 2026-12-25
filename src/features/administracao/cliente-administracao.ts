import type { Convite, DadosAdministracao } from "@/features/administracao/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, RecusaError } from "@/lib/api"

const URL_CONVITES = "/api/administracao/convites"

async function postar(url: string, dados?: unknown): Promise<Convite> {
  const resposta = await fetchApi(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(dados) })
  if (resposta.ok) return resposta.json() as Promise<Convite>
  // O proxy pode responder com uma página HTML no lugar do JSON da API.
  const corpo = (await resposta.json().catch(() => null)) as { erro?: string } | null
  throw corpo?.erro ? new RecusaError(corpo.erro) : new Error(`Falha ${resposta.status} em ${url}`)
}

export const lerAdministracao = async () => lerResposta<DadosAdministracao>(URL_CONVITES, await fetchApi(URL_CONVITES))
export const convidar = (email: string) => postar(URL_CONVITES, { email })
export const reenviar = (id: string) => postar(`${URL_CONVITES}/${id}/reenviar`)
export const cancelar = (id: string) => postar(`${URL_CONVITES}/${id}/cancelar`)
