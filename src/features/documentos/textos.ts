import { z } from "zod"

/** Em caracteres, como o servidor também conta: um emoji vale um. */
export const MAX_TEXTO = 10_000

export const textoSchema = z.string().max(MAX_TEXTO, "Use até 10.000 caracteres nesta seção.")
