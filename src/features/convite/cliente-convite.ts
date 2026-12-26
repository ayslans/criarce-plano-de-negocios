import type { TipoDocumento } from "@/features/documentos/tipos"
import { postarApi, RecusaError, SessaoExpiradaError } from "@/lib/api"
import { armazenamentoDaAba } from "@/lib/armazenamento"

export type TipoConvite = "mentor" | "equipe"

/** O que impede o aceite. Em "sem-sessao", a API disse que não há sessão: falha de rede é erro, e não situação. */
export type Impedimento = { situacao: "sem-sessao" | "outro-email" | "indisponivel" } | { situacao: "recusado"; texto: string }
/** `documentos`: os da pessoa. Os de `repetidos`, que a equipe também tem, ficam guardados, e os colegas passam a ver os outros. */
export type Consulta =
  | Impedimento
  | { situacao: "valido"; tipo: "mentor"; nomeSugerido: string | null }
  | { situacao: "valido"; tipo: "equipe"; startup: string; documentos: { id: string; nome: string; tipo: TipoDocumento }[]; repetidos: TipoDocumento[] }
export type Aceite = Impedimento | { situacao: "aceito"; tipo: TipoConvite }

const CHAVE = "criarce:convite"

let leituras = 0

/**
 * Tira do endereço o token que vem depois de `#` e o guarda na aba; sem ele, vale o que já estava guardado.
 * O token só sai daqui no corpo dos dois pedidos. `id` o representa onde ele não pode aparecer.
 */
export function receberToken(): { id: number; token: string | null } {
  const id = ++leituras
  const { hash, pathname, search } = window.location
  const token = hash.slice(1)
  if (!token) return { id, token: armazenamentoDaAba().getItem(CHAVE) }
  window.history.replaceState(null, "", pathname + search)
  const aba = armazenamentoDaAba()
  try {
    aba.setItem(CHAVE, token)
  } catch {
    // Armazenamento cheio: o token vale só nesta página, e o de um link anterior não pode voltar no lugar dele.
    aba.removeItem(CHAVE)
  }
  return { id, token }
}

// Outro link aberto na mesma aba pode já ter trocado o token guardado.
function esquecerToken(token: string) {
  const aba = armazenamentoDaAba()
  if (aba.getItem(CHAVE) === token) aba.removeItem(CHAVE)
}

function impedimento(erro: unknown): Impedimento {
  if (erro instanceof SessaoExpiradaError) return { situacao: "sem-sessao" }
  const motivo = erro instanceof RecusaError ? erro.motivo : undefined
  if (motivo === "recusado") return { situacao: "recusado", texto: (erro as RecusaError).message }
  if (motivo === "outro_email") return { situacao: "outro-email" }
  if (motivo === "indisponivel") return { situacao: "indisponivel" }
  throw erro
}

export async function consultar(token: string): Promise<Consulta> {
  const consulta = await postarApi<Consulta>("/api/convites/consultar", { token }).catch(impedimento)
  if (consulta.situacao === "indisponivel") esquecerToken(token)
  return consulta
}

/** Repetir pela mesma pessoa devolve o mesmo resultado. `nome`, só no convite de mentor. */
export async function aceitar(token: string, nome?: string): Promise<Aceite> {
  const aceite = await postarApi<{ tipo: TipoConvite }>("/api/convites/aceitar", { token, nome }).then(
    ({ tipo }): Aceite => ({ situacao: "aceito", tipo }),
    impedimento,
  )
  if (aceite.situacao === "aceito" || aceite.situacao === "indisponivel") esquecerToken(token)
  return aceite
}
