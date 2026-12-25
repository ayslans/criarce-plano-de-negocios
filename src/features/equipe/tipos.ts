import type { Convite } from "@/features/convite/enviados"
import type { TipoDocumento } from "@/features/prototipo/tipos"

/** `id` é o da participação: quem sai e volta recebe outro. `email` só vem de quem ainda não tem nome gravado. */
export type Pessoa = { id: string; nome: string | null; email: string | null; funcao: string | null; papel: "representante" | "integrante"; voce: boolean }

export type Equipe = {
  id: string
  startup: string
  situacao: "em-formacao" | "formada"
  representante: boolean
  pessoas: Pessoa[]
  /** Nulo para integrante. */
  convites: Convite[] | null
  emailConfigurado: boolean
}

/** Sem equipe, `documentos` são os que a pessoa levaria a uma, e `startup` é a do perfil dela. Sem `tipo`, como na API, o documento é um plano. */
export type LeituraEquipe = { equipe: Equipe | null; documentos: { id: string; nome: string; tipo?: TipoDocumento }[]; temPerfil: boolean; startup: string | null }

/** Cada ação termina com os dados já atualizados, ou falha com o texto para a tela. As que trocam a conta usada recarregam a página. */
export type AcoesEquipe = {
  criar(): Promise<void>
  convidar(email: string): Promise<void>
  reenviar(id: string): Promise<void>
  cancelar(id: string): Promise<void>
  encerrar(id: string): Promise<void>
  representar(id: string): Promise<void>
  sair(): Promise<void>
  desfazer(): Promise<void>
}

export const FORA_DA_EQUIPE = "Você não participa mais da equipe que estava nesta tela."
