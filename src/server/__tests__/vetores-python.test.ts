// @vitest-environment node
// O que o backend em Python grava, o TypeScript abre. Gerado por `backend/tests/gerar_vetores.py`.
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { decifrar } from "@/server/auth/cripto"
import { senhaConfere, senhaSchema } from "@/server/auth/senhas"
import { abrir, abrirJson } from "@/server/seguranca/envelope"

const ler = (nome: string) => JSON.parse(readFileSync(`backend/tests/vetores/${nome}.json`, "utf8"))
const vetores = ler("python")
const chave = Buffer.from(ler("typescript").chaves.cifra, "hex")
const bytes = (base64: string) => Buffer.from(base64, "base64")

describe("vetores do Python", () => {
  it("abre o envelope de texto", () => {
    const { selado, contexto, texto } = vetores.envelope
    expect(texto).toMatch(/ç.*🌵/u)
    expect(abrir(bytes(selado), chave, contexto).toString("utf8")).toBe(texto)
  })

  it("abre o envelope de JSON", () => {
    const { selado, contexto, valor } = vetores.envelopeJson
    expect(valor.nome).toMatch(/ç.*🚀/u)
    expect(abrirJson(bytes(selado), chave, contexto)).toEqual(valor)
  })

  it("decifra o token", () => {
    expect(decifrar(vetores.tokenCifrado.selado, chave)).toBe(vetores.tokenCifrado.texto)
  })

  it("confere a senha", async () => {
    const { senha, selado } = vetores.senha
    expect(await senhaConfere(senhaSchema.parse(senha), selado)).toBe(true)
    expect(await senhaConfere(senhaSchema.parse(`${senha}x`), selado)).toBe(false)
  })
})
