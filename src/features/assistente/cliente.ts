import type { BlocoId, Rascunho } from "@/features/assistente/blocos"
import type { TipoDeTexto } from "@/features/documentos/secoes"
import { fetchApi } from "@/lib/api"

export type EstadoAssistente = { disponivel: boolean; consentido: boolean }
export type Sugestao = {
  campos: { id: string; valores: string[] }[]
  fontes: { arquivo: string; pagina: number | null }[]
}

/** A mensagem vem do servidor e pode ser mostrada como está. */
export class ErroAssistente extends Error {
  constructor(
    readonly status: number,
    mensagem = "Não foi possível falar com o assistente agora. Seu texto não foi alterado.",
  ) {
    super(mensagem)
  }
}

async function pedir<T>(url: string, init?: Parameters<typeof fetchApi>[1]): Promise<T> {
  const resposta = await fetchApi(url, init, () => init?.signal?.throwIfAborted())
  if (resposta.ok) return resposta.json() as Promise<T>
  // O proxy pode responder com uma página HTML no lugar do JSON da API.
  const corpo = (await resposta.json().catch(() => null)) as { erro?: string } | null
  throw new ErroAssistente(resposta.status, corpo?.erro)
}

const enviarJson = (dados: unknown) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(dados),
})

export const consultarAssistente = () => pedir<EstadoAssistente>("/api/assistente")
export const consentir = (versao: number) => pedir<EstadoAssistente>("/api/assistente", enviarJson({ versao }))
export const retirarConsentimento = () => pedir<EstadoAssistente>("/api/assistente", { method: "DELETE" })
export const pedirSugestao = (planoId: string, bloco: BlocoId, rascunho: Rascunho, signal: AbortSignal) =>
  pedir<Sugestao>(`/api/plans/${planoId}/sugestoes`, { ...enviarJson({ bloco, rascunho }), signal })
export const pedirSugestaoDoDocumento = (tipo: TipoDeTexto, secao: string, texto: string, signal: AbortSignal) =>
  pedir<Sugestao>(`/api/documentos/${tipo}/sugestoes`, { ...enviarJson({ secao, texto }), signal })
