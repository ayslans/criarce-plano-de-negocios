// @vitest-environment node
import { randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import { abrir, abrirJson, selar, selarJson } from "../envelope"

const chave = randomBytes(32)
const conteudo = Buffer.from("segredo")

describe("envelope", () => {
  it("sela e abre um plano em JSON", () => {
    const plano = planoPadrao("x")
    expect(abrirJson(selarJson(plano, chave, "plano:1"), chave, "plano:1")).toEqual(plano)
  })

  it("guarda iv, tag e dados, com IV novo a cada vez", () => {
    const a = selar(conteudo, chave, "c")
    expect(a).toHaveLength(12 + 16 + conteudo.length)
    expect(a.equals(selar(conteudo, chave, "c"))).toBe(false)
    expect(abrir(a, chave, "c")).toEqual(conteudo)
  })

  it("recusa contexto, chave ou byte diferentes", () => {
    const selado = selar(conteudo, chave, "c")
    expect(() => abrir(selado, chave, "outro")).toThrow()
    expect(() => abrir(selado, randomBytes(32), "c")).toThrow()
    for (const posicao of [0, 12, 28]) {
      const adulterado = Buffer.from(selado)
      adulterado[posicao] ^= 1
      expect(() => abrir(adulterado, chave, "c")).toThrow()
    }
  })

  it("recusa envelope menor que iv e tag", () => {
    expect(() => abrir(randomBytes(27), chave, "c")).toThrow("Envelope inválido")
  })
})
