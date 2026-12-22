import { createHash, createHmac } from "node:crypto"

// Metadados de envio mudam a cada tentativa e não fazem parte do pedido.
const IGNORADOS = ["trace_id", "sent_at", "attempt_number", "user_agent"]

const texto = (valor: string) => JSON.stringify(valor.normalize("NFC").trim().replace(/\s+/g, " "))

function escrever(valor: unknown, ignorados: string[] = []): string {
  if (typeof valor === "string") return texto(valor)
  if (typeof valor === "number") return valor.toFixed(10)
  if (Array.isArray(valor)) return `[${Array.from(valor, (item) => escrever(item)).join(",")}]`
  if (typeof valor !== "object" || valor === null) return JSON.stringify(valor ?? null)
  const campos = Object.entries(valor)
    .filter(([nome, item]) => item !== undefined && !ignorados.includes(nome))
    .sort(([a], [b]) => (a < b ? -1 : 1))
  return `{${campos.map(([nome, item]) => `${JSON.stringify(nome)}:${escrever(item)}`).join(",")}}`
}

export const canonicalizar = (valor: unknown) => escrever(valor, IGNORADOS)

export const sha256 = (entrada: string) => createHash("sha256").update(entrada).digest("hex")

// Com a chave da conta: um hash simples de conteúdo previsível, como o nome do plano, seria confirmado por dicionário.
const assinar = (chave: Buffer, entrada: string) => createHmac("sha256", chave).update(entrada).digest("hex")

export const hashRequisicao = (chave: Buffer, operacao: string, conteudo: unknown) =>
  assinar(chave, `v1|${operacao}|${canonicalizar(conteudo)}`)

export const hashEntidade = (chave: Buffer, tipo: string, conteudo: unknown) =>
  assinar(chave, `v1|entidade|${tipo}|${canonicalizar(conteudo)}`)
