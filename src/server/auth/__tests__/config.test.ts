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
    const https = { GOOGLE_REDIRECT_URI: "https://exemplo.com/auth/google/callback", APP_FRONTEND_URL: "https://exemplo.com/planos" }
    expect(lerConfigAuth({ ...valido, ...https })!.cookieSeguro).toBe(true)
  })
  it("sem RESEND_API_KEY, mesmo vazia, a entrada por e-mail fica desligada", () => {
    expect(lerConfigAuth({ ...valido, RESEND_API_KEY: "", RESEND_FROM: "" })).toMatchObject({ resendApiKey: null, resendFrom: "CriarCE <onboarding@resend.dev>" })
    expect(lerConfigAuth({ ...valido, RESEND_API_KEY: "chave" })!.resendApiKey).toBe("chave")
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
    for (const url of ["http://exemplo.com/caminho", "ftp://localhost/caminho", "caminho"])
      expect(() => lerConfigAuth({ ...valido, [nome]: url })).toThrow(`${nome}: precisa ser uma URL https`)
  })
  it.each([
    ["outra porta", "http://localhost:8080/auth/google/callback"],
    ["outro host", "http://127.0.0.1:3000/auth/google/callback"],
    ["outro protocolo", "https://localhost:3000/auth/google/callback"],
    ["outro caminho", "http://localhost:3000/auth/callback"],
  ])("recusa GOOGLE_REDIRECT_URI com %s", (_caso, uri) => {
    expect(() => lerConfigAuth({ ...valido, GOOGLE_REDIRECT_URI: uri })).toThrow("GOOGLE_REDIRECT_URI: precisa ser")
  })
  it.each(["usuario:senha-sigilosa@localhost/app", "https://u:senha-sigilosa@localhost/app", "postgres://u:senha-sigilosa#1@localhost/app"])(
    "recusa DATABASE_URL malformada sem mostrar o valor (%#)",
    (url) => {
      const erro = capturar(() => lerConfigAuth({ ...valido, DATABASE_URL: url }))
      expect(erro.message).toContain("DATABASE_URL")
      expect(erro.message).not.toContain("sigilosa")
    },
  )
  it("aceita DATABASE_URL com postgresql://", () => {
    expect(() => lerConfigAuth({ ...valido, DATABASE_URL: "postgresql://u:s@localhost/app" })).not.toThrow()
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
