import type { DadosAdministracao, Mentor, Startup } from "@/features/administracao/tipos"
import type { Convite } from "@/features/convite/enviados"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, postarApi } from "@/lib/api"

const BASE = "/api/administracao"
const URL_CONVITES = `${BASE}/convites`

const ler = async <T,>(url: string) => lerResposta<T>(url, await fetchApi(url))

/** As três leituras valem juntas: se uma falhar, a tela não mostra as outras como se fosse tudo. */
export async function lerAdministracao(): Promise<DadosAdministracao> {
  const [convites, mentores, startups] = await Promise.all([
    ler<Pick<DadosAdministracao, "convites" | "emailConfigurado">>(URL_CONVITES),
    ler<{ mentores: Mentor[] }>(`${BASE}/mentores`),
    ler<{ startups: Startup[] }>(`${BASE}/startups`),
  ])
  return { ...convites, ...mentores, ...startups }
}

export const convidar = (email: string) => postarApi<Convite>(URL_CONVITES, { email })
export const reenviar = (id: string) => postarApi<Convite>(`${URL_CONVITES}/${id}/reenviar`)
export const cancelar = (id: string) => postarApi<Convite>(`${URL_CONVITES}/${id}/cancelar`)
export const vincular = (mentorId: string, equipeId: string) => postarApi<{ id: string }>(`${BASE}/vinculos`, { mentorId, equipeId })
export const encerrarVinculo = (id: string) => postarApi<void>(`${BASE}/vinculos/${id}/encerrar`)
export const encerrarAcesso = (id: string) => postarApi<void>(`${BASE}/mentores/${id}/encerrar`)
export const concluirFase = (startupId: string, fase: number) => postarApi<void>(`${BASE}/startups/${startupId}/fases/${fase}/concluir`)
export const desfazerFase = (startupId: string, fase: number) => postarApi<void>(`${BASE}/startups/${startupId}/fases/${fase}/desfazer`)
