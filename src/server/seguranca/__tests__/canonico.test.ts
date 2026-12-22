// @vitest-environment node
import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"
import { canonicalizar, hashEntidade, hashRequisicao, sha256 } from "../canonico"

const igual = (a: unknown, b: unknown) => expect(canonicalizar(a)).toBe(canonicalizar(b))
const difere = (a: unknown, b: unknown) => expect(canonicalizar(a)).not.toBe(canonicalizar(b))

describe("canonicalizar", () => {
  it("ignora a ordem das chaves, mas não a das listas", () => {
    igual({ b: 1, a: { d: 2, c: 3 } }, { a: { c: 3, d: 2 }, b: 1 })
    difere([1, 2], [2, 1])
  })

  it("normaliza espaços e Unicode nos textos", () => {
    igual("  a \t\n b ", "a b")
    igual("e\u0301", "\u00e9")
  })

  it("escreve números com 10 casas, sem aspas", () => {
    expect(canonicalizar(150)).toBe("150.0000000000")
    igual(-0, 0)
    difere({ a: 1 }, { a: "1" })
  })

  it("omite propriedades undefined e mantém a posição nas listas", () => {
    igual({ a: 1, b: undefined }, { a: 1 })
    expect(canonicalizar([undefined, null])).toBe("[null,null]")
  })

  it("ignora metadados de envio só na raiz", () => {
    for (const campo of ["trace_id", "sent_at", "attempt_number", "user_agent"]) {
      igual({ a: 1, [campo]: "x" }, { a: 1 })
      difere({ a: { [campo]: "x" } }, { a: {} })
    }
  })
})

describe("hashes", () => {
  it("sha256 em hex", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  })

  const chave = Buffer.alloc(32, 1)
  const hmac = (texto: string) => createHmac("sha256", chave).update(texto).digest("hex")

  it("hashRequisicao é o HMAC de versão, operação e conteúdo", () => {
    expect(hashRequisicao(chave, "a", { n: 1 })).toBe(hmac('v1|a|{"n":1.0000000000}'))
    expect(hashRequisicao(chave, "a", 1)).not.toBe(hashRequisicao(chave, "b", 1))
  })

  it("hashEntidade tem prefixo próprio: nunca coincide com o hash de um pedido", () => {
    expect(hashEntidade(chave, "a", { n: 1 })).toBe(hmac('v1|entidade|a|{"n":1.0000000000}'))
    expect(hashEntidade(chave, "a", 1)).not.toBe(hashRequisicao(chave, "a", 1))
  })

  it("chaves diferentes dão hashes diferentes para o mesmo conteúdo", () => {
    const outra = Buffer.alloc(32, 2)
    expect(hashRequisicao(chave, "a", 1)).not.toBe(hashRequisicao(outra, "a", 1))
    expect(hashEntidade(chave, "a", 1)).not.toBe(hashEntidade(outra, "a", 1))
  })
})
