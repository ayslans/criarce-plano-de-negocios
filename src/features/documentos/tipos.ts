export type Situacao = "nao-iniciado" | "em-preenchimento" | "em-avaliacao" | "ajustes" | "aceito"
export type Impedimento = "sem_equipe" | "equipe_incompleta" | "sem_mentor" | "nao_representante"

export type TipoDocumento = "plano" | "requisitos" | "levantamento"

export const nomesDocumento: Record<TipoDocumento, string> = {
  plano: "Plano de Negócios",
  requisitos: "Documento de Requisitos",
  levantamento: "Levantamento Técnico",
}

/** Os planos têm nome próprio. Os outros são únicos, e o nome é o do tipo. */
export const nomeCompleto = ({ tipo, nome }: { tipo: TipoDocumento; nome: string }) => (tipo === "plano" ? `${nomesDocumento.plano}: ${nome}` : nomesDocumento[tipo])

/** `prazo` em AAAA-MM-DD, só nos ajustes. `data`: um dia, no protótipo, ou um instante, na API. */
export type Parecer = { id: string; resultado: "aceito" | "ajustes"; orientacao: string; prazo: string | null; autoria: string; data: string }

export type DocumentoDaJornada = {
  tipo: TipoDocumento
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
