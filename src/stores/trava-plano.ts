/** O protótipo troca esta função para travar planos em avaliação ou aceitos. No app com servidor, nada trava. */
export const travaPlano: { travado: (id: string) => boolean } = { travado: () => false }
