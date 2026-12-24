export type UsuarioId = "marina" | "caio" | "helena"
/** A startup é identificada por quem a representa. */
export type StartupId = "marina" | "caio"
export type TipoDocumento = "plano" | "requisitos" | "levantamento"
export type Situacao = "nao-iniciado" | "em-preenchimento" | "em-avaliacao" | "ajustes" | "aceito"
export type Trilha = "ideacao" | "tracao"
export type Perfil = { nome: string; startup: string; papel: string; cidade: string; telefone: string; maiorDeIdade: boolean }
/** Datas em AAAA-MM-DD. */
export type Parecer = { resultado: "aceito" | "ajustes"; orientacao: string; prazo: string | null; autoria: string; data: string }
/** O parecer mais novo fica no fim. */
export type Documento = { situacao: Situacao; respostas: Record<string, string>; enviadoEm: string | null; pareceres: Parecer[] }
export type Jornada = { perfil: Perfil | null; trilha: Trilha | null; documentos: Record<TipoDocumento, Documento> }
export type Usuario = { id: UsuarioId; nome: string; papel: "startup" | "mentor"; descricaoPapel: string; texto: string; etiqueta: string }

export const editavel = (situacao: Situacao): boolean => situacao !== "em-avaliacao" && situacao !== "aceito"

/** O Ivo chama a pessoa pelo primeiro nome. */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0]

export const planoDaStartup: Record<StartupId, string> = { marina: "prototipo-marina", caio: "prototipo-caio" }

export const nomesDocumento: Record<TipoDocumento, string> = {
  plano: "Plano de Negócios",
  requisitos: "Documento de Requisitos",
  levantamento: "Levantamento Técnico",
}
