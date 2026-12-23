// @vitest-environment node
import { describe, expect, it } from "vitest"
import { lerConfigWeb, nomeDoCookieDeSessao } from "@/lib/config-web"

const valido = { NODE_ENV: "production", APP_FRONTEND_URL: "https://exemplo.com/planos", API_URL: "http://api:8000" }

describe("lerConfigWeb", () => {
  it("lê a configuração completa", () => {
    expect(lerConfigWeb(valido)).toEqual({ appUrl: "https://exemplo.com/planos", apiUrl: "http://api:8000", cookieSeguro: true, loginAtivo: true })
  })

  it("em http local o cookie não é seguro", () => {
    expect(lerConfigWeb({ ...valido, APP_FRONTEND_URL: "http://localhost:3000/planos" }).cookieSeguro).toBe(false)
  })

  it("lista de uma vez as variáveis ausentes; vazio conta como ausente", () => {
    expect(() => lerConfigWeb({ ...valido, APP_FRONTEND_URL: "", API_URL: "" })).toThrow(
      "Configuração da interface inválida:\n- APP_FRONTEND_URL: ausente\n- API_URL: ausente",
    )
  })

  it("fora de produção, API_URL tem padrão local", () => {
    expect(lerConfigWeb({ ...valido, NODE_ENV: "development", API_URL: "" }).apiUrl).toBe("http://127.0.0.1:8000")
  })

  it.each([
    ["APP_FRONTEND_URL", "http://sigilosa.com/planos"],
    ["APP_FRONTEND_URL", "sigilosa"],
    ["API_URL", "ftp://sigilosa"],
    ["API_URL", "sigilosa:8000"],
    ["API_URL", "http://api:8000/sigilosa"],
    ["API_URL", "http://api:8000/?sigilosa=1"],
    ["API_URL", "http://api:8000/#sigilosa"],
  ])("recusa %s malformada sem mostrar o valor (%#)", (nome, valor) => {
    const ler = () => lerConfigWeb({ ...valido, [nome]: valor })
    expect(ler).toThrow(`- ${nome}: precisa ser uma URL`)
    expect(ler).not.toThrow("sigilosa")
  })

  it("aceita API_URL com a barra final", () => {
    expect(lerConfigWeb({ ...valido, API_URL: "http://api:8000/" }).apiUrl).toBe("http://api:8000/")
  })

  it("AUTH_DESATIVADA=1 dispensa APP_FRONTEND_URL em desenvolvimento e lança em produção", () => {
    expect(lerConfigWeb({ AUTH_DESATIVADA: "1", NODE_ENV: "development" }).loginAtivo).toBe(false)
    expect(() => lerConfigWeb({ ...valido, AUTH_DESATIVADA: "1" })).toThrow("AUTH_DESATIVADA=1 não é permitida em produção")
  })
})

it("o cookie de sessão leva __Host- só em https", () => {
  expect([nomeDoCookieDeSessao(true), nomeDoCookieDeSessao(false)]).toEqual(["__Host-criarce_sessao", "criarce_sessao"])
})
