import type { Jornada, LeituraJornada, MudancaJornada } from "@/features/jornada/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, gravarApi } from "@/lib/api"

const URL_JORNADA = "/api/jornada"

export const lerJornada = async () => lerResposta<LeituraJornada>(URL_JORNADA, await fetchApi(URL_JORNADA))

/** O PUT substitui a jornada inteira: relê antes, para não desfazer o que outra aba gravou. */
export async function gravarJornada(mudanca: MudancaJornada): Promise<Jornada> {
  const { jornada, equipe } = await lerJornada()
  const nova = "perfil" in mudanca ? { perfil: { ...mudanca.perfil, ...jornada?.perfil, ...mudanca.alterados } } : mudanca
  return gravarApi<Jornada>("PUT", URL_JORNADA, { trilha: equipe?.trilha ?? null, ...jornada, ...nova })
}
