export type Situacao = "nao-iniciado" | "em-preenchimento" | "em-avaliacao" | "ajustes" | "aceito"
export type Impedimento = "sem_equipe" | "equipe_incompleta" | "sem_mentor" | "nao_representante"

export type DocumentoDaJornada = {
  tipo: "plano"
  situacao: Situacao
  /** Nulo até o primeiro envio: antes dele, a representante ainda não escolheu o plano da jornada. */
  planoId: string | null
  enviadoEm: string | null
  /** AAAA-MM-DD, só com ajustes pedidos. */
  prazo: string | null
  mentor: string | null
  representante: string | null
  impedimento: Impedimento | null
}

export type Documentos = { documentos: DocumentoDaJornada[]; avisoPorEmail: boolean }

export const editavel = (situacao: Situacao): boolean => situacao !== "em-avaliacao" && situacao !== "aceito"
