import { z } from "zod"

const obrigatorio = (maximo: number, falta: string) => z.string().trim().min(1, falta).max(maximo, `Use até ${maximo} caracteres.`)

const telefoneValido = (t: string) => t === "" || (t.length <= 30 && /^[\d\s()-]+$/.test(t) && /^\d{10,11}$/.test(t.replace(/\D/g, "")))

/** As mesmas regras de `backend/src/criarce/jornada/schema.py`. */
export const perfilSchema = z.object({
  nome: obrigatorio(120, "Informe o nome."),
  startup: obrigatorio(120, "Informe o nome da startup."),
  papel: obrigatorio(80, "Informe o seu papel na startup."),
  cidade: obrigatorio(80, "Informe a cidade."),
  telefone: z.string().trim().refine(telefoneValido, "Informe o telefone com DDD, com 10 ou 11 dígitos."),
  maiorDeIdade: z.boolean().refine(Boolean, "Confirme que você tem 18 anos ou mais."),
})
