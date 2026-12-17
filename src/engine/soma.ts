/** SUM() da planilha. */
export const soma = (valores: readonly number[]): number => valores.reduce((total, v) => total + v, 0)
