import type { Jornada, LeituraJornada } from "@/features/jornada/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"

const URL_JORNADA = "/api/jornada"

export const lerJornada = async () => lerResposta<LeituraJornada>(URL_JORNADA, await fetchApi(URL_JORNADA))

/** O PUT substitui a jornada inteira: relê antes, para não desfazer o que outra aba gravou. */
export async function gravarJornada(mudanca: Partial<Jornada>): Promise<Jornada> {
  const { jornada, equipe } = await lerJornada()
  const body = JSON.stringify({ trilha: equipe?.trilha ?? null, ...jornada, ...mudanca })
  return lerResposta<Jornada>(URL_JORNADA, await fetchApi(URL_JORNADA, { method: "PUT", headers: { "content-type": "application/json" }, body }))
}
