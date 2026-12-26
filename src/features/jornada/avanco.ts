import { useLeitura } from "@/features/conta/leitura"
import type { Parecer, Situacao } from "@/features/documentos/tipos"
import { FASES } from "@/features/jornada/fases"
import { SELOS } from "@/features/jornada/selos"
import { lerResposta, repetirConsulta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"

export type FaseDoMapa = { numero: number; concluidaEm: string | null; selo: { nome: string; texto: string } | null }
/** `prazo` em AAAA-MM-DD, só com ajustes pedidos. */
export type Proximo = { tipo: "parecer" | "continuar" | "comecar" | "criarce"; fase: number; prazo: string | null }
/** `proximo` nulo: nada depende da startup nem do CriarCE. */
export type Avanco = { fases: FaseDoMapa[]; proximo: Proximo | null }

const URL_AVANCO = "/api/jornada/avanco"
export const CHAVE_AVANCO = ["avanco"]

export const lerAvanco = async () => lerResposta<Avanco>(URL_AVANCO, await fetchApi(URL_AVANCO))

/** Relido ao voltar à aba: o parecer e o registro são feitos por outras pessoas. */
export const useAvanco = (enabled: boolean) => useLeitura(CHAVE_AVANCO, lerAvanco, repetirConsulta, { enabled, staleTime: 0, refetchOnWindowFocus: true })

/** O parecer mais novo fica no fim. */
type Documento = { situacao: Situacao; pareceres: Parecer[] }

function proximoPasso({ situacao, pareceres }: Documento, fases: FaseDoMapa[]): Proximo | null {
  const fase = FASES.findIndex(({ documento }) => documento === "plano") + 1
  if (situacao === "ajustes") return { tipo: "parecer", fase, prazo: pareceres.at(-1)?.prazo ?? null }
  if (situacao === "em-preenchimento") return { tipo: "continuar", fase, prazo: null }
  if (situacao === "nao-iniciado") return { tipo: "comecar", fase, prazo: null }
  const aberta = fases.find(({ numero, concluidaEm }) => !concluidaEm && !FASES[numero - 1].documento)
  return aberta ? { tipo: "criarce", fase: aberta.numero, prazo: null } : null
}

/** Só no protótipo, com as regras de `jornada/avanco.py`. `conclusoes`: a data de cada fase registrada pelo CriarCE. */
export function calcularAvanco(documentos: Record<"plano" | "requisitos", Documento>, conclusoes: Record<number, string>): Avanco {
  const fases = FASES.map(({ documento }, i) => {
    const parecer = documento && documentos[documento].pareceres.at(-1)
    const doAceite = parecer?.resultado === "aceito" ? parecer.data : null
    const concluidaEm = documento ? doAceite : (conclusoes[i + 1] ?? null)
    return { numero: i + 1, concluidaEm, selo: concluidaEm ? SELOS[i] : null }
  })
  return { fases, proximo: proximoPasso(documentos.plano, fases) }
}
