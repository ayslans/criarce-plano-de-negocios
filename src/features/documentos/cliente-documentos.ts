import type { DocumentoDaJornada, Documentos, Parecer, TipoDocumento } from "@/features/documentos/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi, RecusaError } from "@/lib/api"

const URL_DOCUMENTOS = "/api/documentos"

export const lerDocumentos = async () => lerResposta<Documentos>(URL_DOCUMENTOS, await fetchApi(URL_DOCUMENTOS))

/** Do mais novo ao mais antigo. */
export async function lerPareceres(tipo: TipoDocumento): Promise<Parecer[]> {
  const url = `${URL_DOCUMENTOS}/${tipo}/pareceres`
  return (await lerResposta<{ pareceres: Parecer[] }>(url, await fetchApi(url))).pareceres
}

/**
 * Pedido com efeito único por `chave`. Só a recusa definitiva vira `RecusaError`: qualquer outra falha pode ter dado certo,
 * e a repetição usa a mesma chave.
 */
export async function pedirUmaVez<T>(url: string, dados: unknown, chave: string, opcoes: { method?: "PUT"; keepalive?: boolean } = {}): Promise<T> {
  const resposta = await fetchApi(url, {
    method: "POST",
    ...opcoes,
    headers: { "content-type": "application/json", "idempotency-key": chave },
    body: JSON.stringify(dados),
  })
  // Com Retry-After, o primeiro pedido ainda está em andamento.
  if (resposta.status >= 400 && resposta.status < 500 && !resposta.headers.has("retry-after")) {
    const corpo = (await resposta.json().catch(() => null)) as { erro?: string; motivo?: string; campo?: string } | null
    if (corpo?.erro) throw new RecusaError(corpo.erro, corpo.motivo, corpo.campo)
  }
  return lerResposta<T>(url, resposta)
}

/** `versao`: a da leitura que a pessoa conferiu. `planoId`, só no plano. */
export const enviarDocumento = (tipo: TipoDocumento, pedido: { planoId?: string; versao: string }, chave: string) =>
  pedirUmaVez<DocumentoDaJornada>(`${URL_DOCUMENTOS}/${tipo}/envio`, pedido, chave)
