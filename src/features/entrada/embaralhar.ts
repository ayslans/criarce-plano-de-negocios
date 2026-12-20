/**
 * Fisher-Yates sem alterar a lista recebida. Se a primeira e a última startup forem do mesmo segmento,
 * a última troca de lugar com outra de segmento diferente, para variar a emenda do fluxo contínuo.
 */
export function embaralharPortfolio<T extends { segmento: string }>(itens: readonly T[], aleatorio: () => number = Math.random): T[] {
  const lista = [...itens]
  for (let i = lista.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1))
    ;[lista[i], lista[j]] = [lista[j], lista[i]]
  }
  const ultimo = lista.length - 1
  if (ultimo < 2 || lista[0].segmento !== lista[ultimo].segmento) return lista
  const troca = lista.findIndex((s, i) => i > 0 && i < ultimo && s.segmento !== lista[0].segmento)
  if (troca > 0) [lista[troca], lista[ultimo]] = [lista[ultimo], lista[troca]]
  return lista
}
