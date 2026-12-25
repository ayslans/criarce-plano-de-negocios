import type { Jornada, LeituraJornada, MudancaJornada } from "@/features/jornada/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, gravarApi } from "@/lib/api"

const URL_JORNADA = "/api/jornada"

export const lerJornada = async () => lerResposta<LeituraJornada>(URL_JORNADA, await fetchApi(URL_JORNADA))

/** O PUT substitui a jornada inteira: relê antes, para não desfazer o que outra aba gravou. */
export async function gravarJornada(mudanca: MudancaJornada): Promise<Jornada> {
  const { jornada, equipe } = await lerJornada()
  // No primeiro perfil de quem já está na equipe, um colega pode ter trocado a startup ou a cidade com o formulário aberto.
  const daEquipe = equipe && { startup: equipe.startup, cidade: equipe.cidade }
  const nova = "perfil" in mudanca ? { perfil: { ...mudanca.perfil, ...daEquipe, ...jornada?.perfil, ...mudanca.alterados } } : mudanca
  return gravarApi<Jornada>("PUT", URL_JORNADA, { trilha: equipe?.trilha ?? null, ...jornada, ...nova })
}
