import type { DadosAdministracao } from "@/features/administracao/tipos"
import type { Convite } from "@/features/convite/enviados"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, postarApi } from "@/lib/api"

const URL_CONVITES = "/api/administracao/convites"

export const lerAdministracao = async () => lerResposta<DadosAdministracao>(URL_CONVITES, await fetchApi(URL_CONVITES))
export const convidar = (email: string) => postarApi<Convite>(URL_CONVITES, { email })
export const reenviar = (id: string) => postarApi<Convite>(`${URL_CONVITES}/${id}/reenviar`)
export const cancelar = (id: string) => postarApi<Convite>(`${URL_CONVITES}/${id}/cancelar`)
