import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

const ALGORITMO = "aes-256-gcm"

export function cifrar(texto: string, chave: Buffer): string {
  const iv = randomBytes(12)
  const cifra = createCipheriv(ALGORITMO, chave, iv)
  const dados = Buffer.concat([cifra.update(texto, "utf8"), cifra.final()])
  return [iv, cifra.getAuthTag(), dados].map((parte) => parte.toString("base64")).join(":")
}

export function decifrar(cifrado: string, chave: Buffer): string {
  const partes = cifrado.split(":")
  const [iv, tag, dados] = partes.map((parte) => Buffer.from(parte, "base64"))
  if (partes.length !== 3 || iv.length !== 12 || tag.length !== 16) throw new Error("Conteúdo cifrado inválido")
  // Sem authTagLength o GCM aceita tag truncada.
  const decifra = createDecipheriv(ALGORITMO, chave, iv, { authTagLength: 16 }).setAuthTag(tag)
  return Buffer.concat([decifra.update(dados), decifra.final()]).toString("utf8")
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}
