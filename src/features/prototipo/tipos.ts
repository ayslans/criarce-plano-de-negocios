import type { TipoConta } from "@/features/conta/cliente-conta"
import type { Perfil, Trilha } from "@/features/jornada/tipos"

export type UsuarioId = "marina" | "caio" | "helena" | "rafael"
/** A startup é identificada por quem a representa. */
export type StartupId = "marina" | "caio"
export type TipoDocumento = "plano" | "requisitos" | "levantamento"
export type Situacao = "nao-iniciado" | "em-preenchimento" | "em-avaliacao" | "ajustes" | "aceito"
/** Datas em AAAA-MM-DD. */
export type Parecer = { resultado: "aceito" | "ajustes"; orientacao: string; prazo: string | null; autoria: string; data: string }
/** O parecer mais novo fica no fim. */
export type Documento = { situacao: Situacao; respostas: Record<string, string>; enviadoEm: string | null; pareceres: Parecer[] }
export type Jornada = { perfil: Perfil | null; trilha: Trilha | null; documentos: Record<TipoDocumento, Documento> }
/** `colega`: a função de Bruna, a única pessoa que participa além de quem representa a startup. `mentoria`: o vínculo com Helena, que vale enquanto ela tem acesso. */
export type EquipeDaStartup = { colega: "representante" | "integrante" | null; mentoria: boolean }
export type Usuario = { id: UsuarioId; nome: string; papel: TipoConta; descricaoPapel: string; texto: string; etiqueta: string }

export const editavel = (situacao: Situacao): boolean => situacao !== "em-avaliacao" && situacao !== "aceito"

export const planoDaStartup: Record<StartupId, string> = { marina: "prototipo-marina", caio: "prototipo-caio" }

export const nomesDocumento: Record<TipoDocumento, string> = {
  plano: "Plano de Negócios",
  requisitos: "Documento de Requisitos",
  levantamento: "Levantamento Técnico",
}
