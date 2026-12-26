import { z } from "zod"

export const MAX_ITENS = 50
const QUANTIDADE = "Informe um número inteiro, de 1 a 9.999."

/** Em caracteres, como o servidor também conta. */
const texto = (maximo: number) => z.string().trim().max(maximo, `Use até ${maximo} caracteres.`)

/** O que o mentor escreve em um item. Os limites são os de `Informado`, no servidor. */
export const itemSchema = z.object({
  item: texto(120).min(1, "Escreva o nome do item."),
  quantidade: z.int(QUANTIDADE).min(1, QUANTIDADE).max(9999, QUANTIDADE),
  especificacoes: texto(500),
  referencia: texto(300),
})
