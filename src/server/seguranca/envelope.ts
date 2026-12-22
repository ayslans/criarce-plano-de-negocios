import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"
import { gunzipSync, gzipSync } from "node:zlib"

const ALGORITMO = "aes-256-gcm"
// Sem authTagLength o GCM aceita tag truncada.
const OPCOES = { authTagLength: 16 } as const

export function selar(conteudo: Buffer, chave: Buffer, contexto: string): Buffer {
  const iv = randomBytes(12)
  const cifra = createCipheriv(ALGORITMO, chave, iv, OPCOES).setAAD(Buffer.from(contexto))
  const dados = Buffer.concat([cifra.update(conteudo), cifra.final()])
  return Buffer.concat([iv, cifra.getAuthTag(), dados])
}

export function abrir(envelope: Buffer, chave: Buffer, contexto: string): Buffer {
  if (envelope.length < 28) throw new Error("Envelope inválido")
  const decifra = createDecipheriv(ALGORITMO, chave, envelope.subarray(0, 12), OPCOES)
    .setAAD(Buffer.from(contexto))
    .setAuthTag(envelope.subarray(12, 28))
  return Buffer.concat([decifra.update(envelope.subarray(28)), decifra.final()])
}

export const selarJson = (valor: unknown, chave: Buffer, contexto: string) =>
  selar(gzipSync(JSON.stringify(valor)), chave, contexto)

export const abrirJson = (envelope: Buffer, chave: Buffer, contexto: string): unknown =>
  JSON.parse(gunzipSync(abrir(envelope, chave, contexto)).toString("utf8"))
