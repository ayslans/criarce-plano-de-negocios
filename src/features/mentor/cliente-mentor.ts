import { pedirUmaVez } from "@/features/documentos/cliente-documentos"
import type { Parecer, Situacao, TipoDocumento } from "@/features/documentos/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"
import type { BusinessPlan } from "@/types/business-plan"

/** `prazo` em AAAA-MM-DD, só com ajustes pedidos. */
export type StartupDoMentor = {
  id: string
  nome: string
  documentos: { tipo: TipoDocumento; situacao: Situacao; enviadoEm: string | null; prazo: string | null }[]
  /** Nula até o primeiro envio da Lista de Compras. */
  listaEnviadaEm: string | null
}

type TextoDoDocumento = { secoes: Record<string, string>; atualizadoEm: string }

/** `pareceres`: do mais novo ao mais antigo. `conteudo`: a versão enviada, em avaliação ou aceita. */
export type DocumentoDoMentor = {
  startup: string
  situacao: Situacao
  enviadoEm: string | null
  envioId: string | null
  pareceres: Parecer[]
  conteudo: BusinessPlan | TextoDoDocumento | null
}

/** `envioId` e `parecerVisto`: o que a pessoa leu ao avaliar. O servidor recusa se algo mudou depois. */
export type PedidoDeParecer = Pick<Parecer, "resultado" | "orientacao" | "prazo"> & { envioId: string | null; parecerVisto: string | null }

export const URL_STARTUPS = "/api/mentor/startups"
const urlDoDocumento = (startup: string, tipo: TipoDocumento) => `${URL_STARTUPS}/${encodeURIComponent(startup)}/documentos/${tipo}`

/** `null`: a pessoa já não alcança o que pediu. É uma resposta, e não uma falha, para tomar na hora o lugar do que foi lido antes. */
export async function lerComAcesso<T>(url: string): Promise<T | null> {
  const resposta = await fetchApi(url)
  return resposta.status === 403 ? null : lerResposta<T>(url, resposta)
}

export const lerStartups = async () => (await lerComAcesso<{ startups: StartupDoMentor[] }>(URL_STARTUPS))?.startups ?? null

export const lerDocumentoDoMentor = (startup: string, tipo: TipoDocumento) => lerComAcesso<DocumentoDoMentor>(urlDoDocumento(startup, tipo))

export const registrarParecer = (startup: string, tipo: TipoDocumento, pedido: PedidoDeParecer, chave: string) =>
  pedirUmaVez<DocumentoDoMentor>(`${urlDoDocumento(startup, tipo)}/pareceres`, pedido, chave)
