import { pedirUmaVez } from "@/features/documentos/cliente-documentos"
import type { Envio, Historico, Lista, ServicoDaLista } from "@/features/lista/tipos"
import { lerComAcesso, URL_STARTUPS } from "@/features/mentor/cliente-mentor"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, RecusaError } from "@/lib/api"

async function pesquisar(url: string, chave: string, signal: AbortSignal): Promise<Lista> {
  const headers = { "content-type": "application/json", "idempotency-key": chave }
  const resposta = await fetchApi(url, { method: "POST", headers, body: "{}", signal }, () => signal.throwIfAborted())
  // Toda resposta da API encerra a tentativa, até a de falha no Serper. A exceção é a que ainda está em andamento.
  const emAndamento = resposta.status === 409 && resposta.headers.has("retry-after")
  if (!resposta.ok && !emAndamento) {
    const corpo = (await resposta.json().catch(() => null)) as { erro?: string; motivo?: string } | null
    if (corpo?.erro) throw new RecusaError(corpo.erro, corpo.motivo)
  }
  return lerResposta(url, resposta)
}

const URL_RECEBIDAS = "/api/documentos/lista"

/** O que a startup recebeu, do envio mais novo ao mais antigo. */
export const lerRecebidas = async () => (await lerResposta<{ envios: Envio[] }>(URL_RECEBIDAS, await fetchApi(URL_RECEBIDAS))).envios

export function listaDaApi(startup: string): ServicoDaLista {
  const url = `${URL_STARTUPS}/${encodeURIComponent(startup)}/lista`
  return {
    ler: () => lerComAcesso<Lista>(url),
    gravar: ({ chave, ...dados }, keepalive) => pedirUmaVez<Lista>(url, dados, chave, { method: "PUT", keepalive }),
    enviar: (versao, chave) => pedirUmaVez<Lista>(`${url}/envios`, { versao }, chave),
    pesquisar: (item, chave, signal) => pesquisar(`${url}/itens/${item}/precos`, chave, signal),
    historico: async (antes) => {
      const endereco = `${url}/historico${antes ? `?antes=${antes}` : ""}`
      return lerResposta<Historico>(endereco, await fetchApi(endereco))
    },
  }
}
