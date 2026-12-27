import type { Parecer, Situacao, TipoDocumento } from "@/features/documentos/tipos"
import type { TipoConta } from "@/features/conta/cliente-conta"
import type { Perfil, Trilha } from "@/features/jornada/tipos"
import type { Alteracao, Envio, Item } from "@/features/lista/tipos"

export type UsuarioId = "marina" | "caio" | "helena" | "rafael"
/** A startup é identificada por quem a representa. */
export type StartupId = "marina" | "caio"
/** `enviadoEm` em AAAA-MM-DD. O parecer mais novo fica no fim. */
export type Documento = { situacao: Situacao; respostas: Record<string, string>; enviadoEm: string | null; pareceres: Parecer[] }
export type Jornada = { perfil: Perfil | null; trilha: Trilha | null; documentos: Record<TipoDocumento, Documento> }
/** `colega`: a função de Bruna, a única pessoa que participa além de quem representa a startup. `mentoria`: o vínculo com Helena, que vale enquanto ela tem acesso. */
export type EquipeDaStartup = { colega: "representante" | "integrante" | null; mentoria: boolean }
/** `envios` e `alteracoes`: do mais novo ao mais antigo. */
export type ListaDaStartup = { versao: number; itens: Item[]; envios: Envio[]; alteracoes: Alteracao[] }
export type Usuario = { id: UsuarioId; nome: string; papel: TipoConta; descricaoPapel: string; texto: string; etiqueta: string }

export { editavel, nomesDocumento, type Parecer, type Situacao, type TipoDocumento } from "@/features/documentos/tipos"

export const planoDaStartup: Record<StartupId, string> = { marina: "prototipo-marina", caio: "prototipo-caio" }
