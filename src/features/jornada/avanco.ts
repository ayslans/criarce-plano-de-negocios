import { useLeitura } from "@/features/conta/leitura"
import { ordemDoIvo, type Parecer, type Situacao, type TipoDocumento } from "@/features/documentos/tipos"
import { FASES } from "@/features/jornada/fases"
import { SELOS } from "@/features/jornada/selos"
import { lerResposta, repetirConsulta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"

export type FaseDoMapa = { numero: number; concluidaEm: string | null; selo: { nome: string; texto: string } | null }
/** `documento` nulo quando o passo é do CriarCE. `fase` nula no Levantamento Técnico, que não conclui nenhuma. `prazo` em AAAA-MM-DD, só com ajustes pedidos. */
export type Proximo =
  | { tipo: "parecer" | "continuar" | "comecar"; documento: TipoDocumento; fase: number | null; prazo: string | null }
  | { tipo: "criarce"; documento: null; fase: number; prazo: null }
/** `proximo` nulo: nada depende da startup nem do CriarCE. */
export type Avanco = { fases: FaseDoMapa[]; proximo: Proximo | null }

const URL_AVANCO = "/api/jornada/avanco"
export const CHAVE_AVANCO = ["avanco"]

export const lerAvanco = async () => lerResposta<Avanco>(URL_AVANCO, await fetchApi(URL_AVANCO))

/** Relido ao voltar à aba: o parecer e o registro são feitos por outras pessoas. */
export const useAvanco = (enabled: boolean) => useLeitura(CHAVE_AVANCO, lerAvanco, repetirConsulta, { enabled, staleTime: 0, refetchOnWindowFocus: true })

/** O parecer mais novo fica no fim. */
type Documento = { situacao: Situacao; pareceres: Parecer[] }

/** Só o que depende da startup. */
const PASSOS = { ajustes: "parecer", "em-preenchimento": "continuar", "nao-iniciado": "comecar" } as const

function proximoPasso(documentos: Record<TipoDocumento, Documento>, fases: FaseDoMapa[]): Proximo | null {
  const lidos = (["plano", "requisitos", "levantamento"] as const).map((tipo) => {
    const { situacao, pareceres } = documentos[tipo]
    return { tipo, situacao, prazo: situacao === "ajustes" ? (pareceres.at(-1)?.prazo ?? null) : null }
  })
  const primeiro = ordemDoIvo(lidos)
  if (primeiro) {
    const { tipo, situacao, prazo } = primeiro
    const fase = FASES.findIndex(({ documento }) => documento === tipo) + 1
    return { tipo: PASSOS[situacao as keyof typeof PASSOS], documento: tipo, fase: fase || null, prazo }
  }
  const aberta = fases.find(({ numero, concluidaEm }) => !concluidaEm && !FASES[numero - 1].documento)
  return aberta ? { tipo: "criarce", documento: null, fase: aberta.numero, prazo: null } : null
}

/** Só no protótipo, com as regras de `jornada/avanco.py`. `conclusoes`: a data de cada fase registrada pelo CriarCE. */
export function calcularAvanco(documentos: Record<TipoDocumento, Documento>, conclusoes: Record<number, string>): Avanco {
  const fases = FASES.map(({ documento }, i) => {
    const parecer = documento && documentos[documento].pareceres.at(-1)
    const doAceite = parecer?.resultado === "aceito" ? parecer.data : null
    const concluidaEm = documento ? doAceite : (conclusoes[i + 1] ?? null)
    return { numero: i + 1, concluidaEm, selo: concluidaEm ? SELOS[i] : null }
  })
  return { fases, proximo: proximoPasso(documentos, fases) }
}
