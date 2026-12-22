// @vitest-environment node
import { randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"
import { cifrar, decifrar, hashToken } from "../cripto"

const chave = randomBytes(32)

describe("cripto", () => {
  it("cifra com IV novo a cada vez e decifra de volta", () => {
    const a = cifrar("token", chave)
    expect(a).not.toBe(cifrar("token", chave))
    expect(Buffer.from(a.split(":")[0], "base64")).toHaveLength(12)
    expect(decifrar(a, chave)).toBe("token")
  })

  it("recusa conteúdo adulterado e chave errada", () => {
    const [iv, tag, dados] = cifrar("token", chave).split(":")
    const outro = Buffer.from(dados, "base64")
    outro[0] ^= 1
    expect(() => decifrar([iv, tag, outro.toString("base64")].join(":"), chave)).toThrow()
    expect(() => decifrar([iv, tag, dados].join(":"), randomBytes(32))).toThrow()
  })

  it("recusa formato inválido, inclusive tag truncada", () => {
    const [iv, tag, dados] = cifrar("token", chave).split(":")
    const curta = Buffer.from(tag, "base64").subarray(0, 4).toString("base64")
    const ivLongo = randomBytes(16).toString("base64")
    for (const ruim of ["", `${iv}:${tag}`, `${iv}:${tag}:${dados}:x`, `${iv}:${curta}:${dados}`, `${ivLongo}:${tag}:${dados}`])
      expect(() => decifrar(ruim, chave)).toThrow("Conteúdo cifrado inválido")
  })

  it("hashToken é o SHA-256 em hex", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  })
})
