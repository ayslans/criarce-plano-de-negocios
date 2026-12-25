export type SituacaoConvite = "pendente" | "nao-enviado" | "aceito" | "vencido" | "cancelado"

/** `email` nulo: apagado 90 dias depois do vencimento ou do cancelamento. `encerradoEm`: do aceite ou do cancelamento. */
export type Convite = { id: string; email: string | null; situacao: SituacaoConvite; criadoEm: string; validoAte: string; encerradoEm: string | null }

/** Cada ação termina com os dados já atualizados, ou falha: `RecusaError` traz o texto para a tela. */
export type AcoesConvite = {
  convidar(email: string): Promise<void>
  reenviar(id: string): Promise<void>
  cancelar(id: string): Promise<void>
}

export const NAO_SAIU = "O e-mail não saiu. Reenvie o convite."

/** O convite renovado fica na posição em que estava; o novo vem primeiro, como na API. */
export const comConvite = (convites: Convite[], novo: Convite) =>
  convites.some(({ id }) => id === novo.id) ? convites.map((c) => (c.id === novo.id ? novo : c)) : [novo, ...convites]
