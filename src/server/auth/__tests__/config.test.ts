// @vitest-environment node
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { lerConfigAuth } from "../config"

const valido = {
  GOOGLE_CLIENT_ID: "cliente-ficticio.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "segredo-ficticio",
  GOOGLE_REDIRECT_URI: "http://localhost:3000/auth/google/callback",
  DATABASE_URL: "postgres://usuario:senha@localhost:5432/app",
  TOKEN_ENCRYPTION_KEY: "ab".repeat(32),
  SESSION_SECRET: "s".repeat(32),
  APP_FRONTEND_URL: "http://localhost:3000/planos",
}
const OBRIGATORIAS = Object.keys(valido)

function capturar(tarefa: () => unknown): Error {
  try {
    tarefa()
  } catch (erro) {
    return erro as Error
  }
  throw new Error("era esperado um erro")
}

describe("lerConfigAuth", () => {
  it("lê a configuração completa", () => {
    const c = lerConfigAuth(valido)!
    expect(c.chaveTokens).toHaveLength(32)
    expect(c.cookieSeguro).toBe(false) // APP_FRONTEND_URL em http://localhost
  })
  it("marca o cookie como seguro em https", () => {
    expect(lerConfigAuth({ ...valido, APP_FRONTEND_URL: "https://exemplo.com/planos" })!.cookieSeguro).toBe(true)
  })
  it.each(OBRIGATORIAS)("sem %s, lança citando o nome", (nome) => {
    expect(() => lerConfigAuth({ ...valido, [nome]: "" })).toThrow(nome)
  })
  it("lista todas as variáveis ausentes de uma vez e nunca mostra valores", () => {
    const erro = capturar(() => lerConfigAuth({ ...valido, GOOGLE_CLIENT_ID: "", TOKEN_ENCRYPTION_KEY: "curta" }))
    expect(erro.message).toMatch(/GOOGLE_CLIENT_ID[\s\S]*TOKEN_ENCRYPTION_KEY/)
    expect(erro.message).not.toContain("curta")
  })
  it.each(["APP_FRONTEND_URL", "GOOGLE_REDIRECT_URI"])("%s só aceita https ou http local", (nome) => {
    expect(() => lerConfigAuth({ ...valido, [nome]: "https://exemplo.com/caminho" })).not.toThrow()
    for (const url of ["http://exemplo.com/caminho", "ftp://localhost/caminho", "caminho"])
      expect(() => lerConfigAuth({ ...valido, [nome]: url })).toThrow(nome)
  })
  it.each(["SESSION_SECRET", "TOKEN_ENCRYPTION_KEY"])("recusa o %s de exemplo do .env.example", (nome) => {
    const exemplo = new RegExp(`^# ${nome}=(.+)$`, "m").exec(readFileSync(".env.example", "utf8"))![1].trim()
    expect(() => lerConfigAuth({ ...valido, [nome]: exemplo })).toThrow(nome)
  })
  it("AUTH_DESATIVADA=1 devolve null em desenvolvimento e lança em produção", () => {
    expect(lerConfigAuth({ AUTH_DESATIVADA: "1", NODE_ENV: "development" })).toBeNull()
    expect(() => lerConfigAuth({ ...valido, AUTH_DESATIVADA: "1", NODE_ENV: "production" })).toThrow("AUTH_DESATIVADA")
  })
})
