import type { TipoDeTexto } from "@/features/documentos/secoes"
import { ConflitoError, lerResposta, motivoDoConflito, recusada } from "@/features/plano/cliente-planos"
import { fetchApi, RecusaError } from "@/lib/api"

/** `versao` como "documento.número". Nula antes da primeira gravação, com as seções vazias. */
export type TextoAberto = { tipo: TipoDeTexto; versao: string | null; atualizadoEm: string | null; secoes: Record<string, string> }

/** `base`: a versão em que o texto se baseou. */
export type EnvioDeTexto = { texto: string; base: string | null; chave: string }

export async function lerTexto(tipo: TipoDeTexto): Promise<TextoAberto> {
  const url = `/api/documentos/${tipo}`
  return lerResposta(url, await fetchApi(url))
}

/** Só `ConflitoError` e `RecusaError` são definitivos: depois de qualquer outra falha, o texto pode ter sido gravado. */
export async function gravarTexto(tipo: TipoDeTexto, campo: string, { texto, base, chave }: EnvioDeTexto, keepalive: boolean): Promise<TextoAberto> {
  const url = `/api/documentos/${tipo}/secoes/${campo}`
  const headers = { "content-type": "application/json", "idempotency-key": chave }
  const resposta = await fetchApi(url, { method: "PATCH", headers, body: JSON.stringify({ texto, base }), keepalive })
  if (!recusada(resposta)) return lerResposta(url, resposta)
  const motivo = await motivoDoConflito(resposta)
  throw motivo ? new ConflitoError(motivo) : new RecusaError("Não foi possível salvar este texto.")
}
