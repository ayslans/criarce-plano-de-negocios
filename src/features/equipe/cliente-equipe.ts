import type { Convite } from "@/features/convite/enviados"
import type { Equipe, LeituraEquipe } from "@/features/equipe/tipos"
import { lerJornada } from "@/features/jornada/cliente-jornada"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, postarApi } from "@/lib/api"

const URL_EQUIPE = "/api/equipe"

export async function lerEquipe(): Promise<LeituraEquipe> {
  const [lida, { jornada }] = await Promise.all([
    fetchApi(URL_EQUIPE).then((resposta) => lerResposta<Pick<LeituraEquipe, "equipe" | "documentos">>(URL_EQUIPE, resposta)),
    lerJornada(),
  ])
  return { ...lida, temPerfil: jornada !== null, startup: jornada?.perfil.startup ?? null }
}

export const criar = () => postarApi<Equipe>(URL_EQUIPE)
export const convidar = (email: string) => postarApi<Convite>(`${URL_EQUIPE}/convites`, { email })
export const reenviar = (id: string) => postarApi<Convite>(`${URL_EQUIPE}/convites/${id}/reenviar`)
export const cancelar = (id: string) => postarApi<Convite>(`${URL_EQUIPE}/convites/${id}/cancelar`)
export const encerrar = (participacao: string) => postarApi<Equipe>(`${URL_EQUIPE}/pessoas/${participacao}/encerrar`)
export const representar = (participacao: string) => postarApi<Equipe>(`${URL_EQUIPE}/pessoas/${participacao}/representar`)
export const sair = (equipe: string) => postarApi<void>(`${URL_EQUIPE}/sair`, { equipe })
export const desfazer = (equipe: string) => postarApi<void>(`${URL_EQUIPE}/desfazer`, { equipe })
