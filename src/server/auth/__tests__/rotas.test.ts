// @vitest-environment node
import { DrizzleQueryError } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { GET as callback } from "@/app/auth/google/callback/route"
import { GET as iniciar } from "@/app/auth/google/route"
import { POST as sair } from "@/app/auth/logout/route"
import type { Db } from "@/server/db/cliente"
import { oauthAccounts, sessoes, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { abrir, assinar, nomeDoCookie } from "../cookies"
import { desafioDe } from "../pkce"
import { acessoDaSessao, criarSessao } from "../sessoes"

let db: Db
const COOKIE_OAUTH = nomeDoCookie("oauth", false)
const COOKIE_SESSAO = nomeDoCookie("sessao", false)
vi.mock("@/server/db/cliente", () => ({ criarDb: () => db }))

const ORIGEM = "http://localhost:3000"
const SEGREDO = "s".repeat(32)
const CODE = "code-sigiloso"
const TOKEN = "token-de-acesso-sigiloso"
const env = {
  AUTH_DESATIVADA: "",
  GOOGLE_CLIENT_ID: "cliente-ficticio.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "segredo-ficticio",
  GOOGLE_REDIRECT_URI: `${ORIGEM}/auth/google/callback`,
  DATABASE_URL: "postgres://usuario:senha@localhost:5432/app",
  TOKEN_ENCRYPTION_KEY: "ab".repeat(32),
  SESSION_SECRET: SEGREDO,
  APP_FRONTEND_URL: `${ORIGEM}/planos`,
}
const perfil = { sub: "sub-1", email: "ana@exemplo.com", email_verified: true, name: "Ana", picture: "https://exemplo.com/ana.png" }
const tokens = { access_token: TOKEN, expires_in: 3599, scope: "openid email profile", token_type: "Bearer" }

const buscar = vi.fn<typeof fetch>()
const log = vi.spyOn(console, "error")

const googleResponde = (dadosPerfil: unknown = perfil) =>
  buscar.mockResolvedValueOnce(Response.json(tokens)).mockResolvedValueOnce(Response.json(dadosPerfil))

// O Host chega sem a porta, como o Nginx encaminha: nenhum destino pode sair de `request.url`.
const pedir = (query: string, cookie?: string) =>
  callback(new Request(`http://localhost/auth/google/callback?${query}`, { headers: cookie ? { cookie } : {} }))
const cookieOAuth = () => `${COOKIE_OAUTH}=${assinar({ state: "estado", verifier: "verificador" }, SEGREDO)}`
const pedirValido = () => pedir(`code=${CODE}&state=estado`, cookieOAuth())

const cookieDe = (res: Response, nome: string) => res.headers.getSetCookie().find((c) => c.startsWith(`${nome}=`))
const valorDe = (cookie: string) => cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";"))

function esperarOAuthLimpo(res: Response) {
  expect(cookieDe(res, COOKIE_OAUTH)).toBe(`${COOKIE_OAUTH}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`)
  expect(res.headers.get("cache-control")).toBe("no-store")
}

async function esperarErroNoLogin(res: Response, erro: string) {
  expect(res.status).toBe(302)
  expect(res.headers.get("location")).toBe(`${ORIGEM}/entrar?erro=${erro}`)
  esperarOAuthLimpo(res)
  expect(cookieDe(res, COOKIE_SESSAO)).toBeUndefined()
}

async function derrubarBanco() {
  const { criarDb } = await vi.importActual<typeof import("@/server/db/cliente")>("@/server/db/cliente")
  db = criarDb("postgres://x:y@127.0.0.1:1/x?connect_timeout=1")
}

beforeEach(async () => {
  db = await criarDbTeste()
  for (const [nome, valor] of Object.entries(env)) vi.stubEnv(nome, valor)
  buscar.mockReset()
  vi.stubGlobal("fetch", buscar)
  log.mockReset().mockImplementation(() => {})
})
afterEach(() => {
  const saida = log.mock.calls.flat().map((a) => (a instanceof Error ? `${a.stack} ${a.cause}` : JSON.stringify(a))).join("\n")
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  for (const segredo of [CODE, TOKEN, env.GOOGLE_CLIENT_SECRET, perfil.email]) expect(saida).not.toContain(segredo)
})

describe("GET /auth/google", () => {
  it("redireciona ao Google com os parâmetros da spec e guarda state e verifier no cookie", () => {
    const res = iniciar()
    expect(res.status).toBe(302)
    expect(res.headers.get("cache-control")).toBe("no-store")
    const cookie = cookieDe(res, COOKIE_OAUTH)!
    expect(cookie).toMatch(/; Path=\/; Max-Age=600; HttpOnly; SameSite=Lax$/)
    const { state, verifier } = abrir(valorDe(cookie), SEGREDO)!

    const url = new URL(res.headers.get("location")!)
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth")
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      response_type: "code",
      scope: "openid email profile",
      state,
      code_challenge: desafioDe(verifier),
      code_challenge_method: "S256",
      prompt: "select_account",
    })
  })

  it("com o login desativado vai para /planos, sem cookie", () => {
    vi.stubEnv("AUTH_DESATIVADA", "1")
    const res = iniciar()
    expect([res.status, res.headers.get("location")]).toEqual([302, "/planos"])
    expect(res.headers.getSetCookie()).toEqual([])
  })
})

describe("GET /auth/google/callback", () => {
  it("cria usuário, vínculo e sessão, e volta para o app", async () => {
    googleResponde()
    const res = await pedirValido()
    expect([res.status, res.headers.get("location")]).toEqual([302, env.APP_FRONTEND_URL])
    esperarOAuthLimpo(res)

    const sessao = cookieDe(res, COOKIE_SESSAO)!
    expect(sessao).toMatch(/; Path=\/; Max-Age=604800; HttpOnly; SameSite=Lax$/)
    const [usuario, ...outros] = await db.select().from(users)
    expect(outros).toEqual([])
    expect(await db.select().from(oauthAccounts)).toHaveLength(1)
    expect((await acessoDaSessao(db, valorDe(sessao)))?.usuarioId).toBe(usuario.id)
  })

  it("em https os cookies saem com Secure e o prefixo __Host-", async () => {
    vi.stubEnv("APP_FRONTEND_URL", "https://exemplo.com/planos")
    vi.stubEnv("GOOGLE_REDIRECT_URI", "https://exemplo.com/auth/google/callback")
    googleResponde()
    const oauth = assinar({ state: "estado", verifier: "verificador" }, SEGREDO)
    const res = await pedir(`code=${CODE}&state=estado`, `${nomeDoCookie("oauth", true)}=${oauth}`)
    expect(res.headers.get("location")).toBe("https://exemplo.com/planos")
    expect(res.headers.getSetCookie()).toHaveLength(2)
    for (const cookie of res.headers.getSetCookie()) expect(cookie).toMatch(/^__Host-.*; Path=\/;.*; Secure$/)
  })

  it("em https o cookie sem o prefixo __Host- não vale", async () => {
    vi.stubEnv("APP_FRONTEND_URL", "https://exemplo.com/planos")
    vi.stubEnv("GOOGLE_REDIRECT_URI", "https://exemplo.com/auth/google/callback")
    expect((await pedirValido()).status).toBe(403)
    expect(buscar).not.toHaveBeenCalled()
  })

  it("troca o código por formulário com os 6 campos e consulta o perfil com o token", async () => {
    googleResponde()
    await pedirValido()
    const [[urlToken, troca], [urlPerfil, consulta]] = buscar.mock.calls
    expect(urlToken).toBe("https://oauth2.googleapis.com/token")
    const enviado = new Request(urlToken as string, troca)
    expect(enviado.method).toBe("POST")
    expect(enviado.headers.get("content-type")).toMatch(/^application\/x-www-form-urlencoded/)
    expect(Object.fromEntries(new URLSearchParams(await enviado.text()))).toEqual({
      code: CODE,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: env.GOOGLE_REDIRECT_URI,
      code_verifier: "verificador",
      grant_type: "authorization_code",
    })
    expect(urlPerfil).toBe("https://openidconnect.googleapis.com/v1/userinfo")
    expect(new Headers(consulta?.headers).get("authorization")).toBe(`Bearer ${TOKEN}`)
    for (const opcoes of [troca, consulta]) expect(opcoes?.signal).toBeInstanceOf(AbortSignal)
  })

  it.each([
    ["access_denied", "cancelado"],
    ["server_error", "tente-novamente"],
  ])("erro %s do Google volta ao login com erro=%s", async (error, erro) => {
    await esperarErroNoLogin(await pedir(`error=${error}&state=estado`, cookieOAuth()), erro)
    expect(buscar).not.toHaveBeenCalled()
  })

  it.each([
    ["sem state", "error=access_denied"],
    ["com state diferente", "error=access_denied&state=outro!"],
  ])("erro do Google %s responde 403 e não apaga o cookie do login em andamento", async (_, query) => {
    const res = await pedir(query, cookieOAuth())
    expect(res.status).toBe(403)
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it.each([
    ["sem cookie", `code=${CODE}&state=estado`, false],
    ["sem state", `code=${CODE}`, true],
    ["com state diferente", `code=${CODE}&state=outro!`, true],
    ["com state de outro tamanho", `code=${CODE}&state=x`, true],
  ])("%s responde 403 sem chamar o Google, sem gravar e sem apagar o cookie", async (_, query, comCookie) => {
    const res = await pedir(query, comCookie ? cookieOAuth() : undefined)
    expect(res.status).toBe(403)
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8")
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.text()).toContain('href="/entrar"')
    expect(res.headers.getSetCookie()).toEqual([])
    expect(buscar).not.toHaveBeenCalled()
    expect(await db.select().from(users)).toEqual([])
  })

  it("com state válido e sem code responde 403 e consome o cookie", async () => {
    const res = await pedir("state=estado", cookieOAuth())
    expect(res.status).toBe(403)
    esperarOAuthLimpo(res)
    expect(buscar).not.toHaveBeenCalled()
    expect(await db.select().from(users)).toEqual([])
  })

  it("código já usado pede nova tentativa", async () => {
    buscar.mockResolvedValueOnce(Response.json({ error: "invalid_grant", error_description: CODE }, { status: 400 }))
    await esperarErroNoLogin(await pedirValido(), "tente-novamente")
  })

  it.each([false, "true", undefined])("email_verified %s é recusado sem gravar", async (email_verified) => {
    googleResponde({ ...perfil, email_verified })
    await esperarErroNoLogin(await pedirValido(), "email")
    expect(await db.select().from(users)).toEqual([])
  })

  it("e-mail já ligado a outra conta Google volta com erro=conta, sem sessão", async () => {
    googleResponde()
    await pedirValido()
    await db.delete(sessoes)
    googleResponde({ ...perfil, sub: "sub-2" })
    await esperarErroNoLogin(await pedirValido(), "conta")
    expect(await db.select().from(sessoes)).toEqual([])
    expect(await db.select().from(oauthAccounts)).toHaveLength(1)
  })

  it.each<[string, () => unknown]>([
    ["falha de rede", () => buscar.mockRejectedValueOnce(new TypeError("fetch failed"))],
    ["tempo esgotado", () => buscar.mockRejectedValueOnce(new DOMException("tempo", "TimeoutError"))],
    ["5xx", () => buscar.mockResolvedValueOnce(new Response(null, { status: 503 }))],
    ["credencial recusada", () => buscar.mockResolvedValueOnce(Response.json({ error: "invalid_client", error_description: env.GOOGLE_CLIENT_SECRET }, { status: 401 }))],
    ["resposta que não é JSON", () => buscar.mockResolvedValueOnce(new Response(TOKEN))],
    ["perfil sem e-mail", () => googleResponde({ sub: "sub-1", email_verified: true })],
    ["perfil recusado", () => buscar.mockResolvedValueOnce(Response.json(tokens)).mockResolvedValueOnce(Response.json({}, { status: 401 }))],
  ])("%s responde 502 e registra o motivo", async (_, preparar) => {
    preparar()
    const res = await pedirValido()
    expect(res.status).toBe(502)
    expect(await res.text()).toContain('href="/entrar"')
    esperarOAuthLimpo(res)
    expect(log).toHaveBeenCalledTimes(1)
    expect(await db.select().from(users)).toEqual([])
  })

  it("banco fora do ar responde 503, sem sessão", async () => {
    await derrubarBanco()
    googleResponde()
    const res = await pedirValido()
    expect(res.status).toBe(503)
    expect(await res.text()).toContain('href="/entrar"')
    esperarOAuthLimpo(res)
    expect(cookieDe(res, COOKIE_SESSAO)).toBeUndefined()
    expect(log.mock.calls).toEqual([["Banco de dados indisponível", { code: "ECONNREFUSED", message: expect.any(String) }]])
  })

  it("falha de consulta que não é de conexão responde 500 e registra só código e nome", async () => {
    // O Postgres recusa o byte nulo em texto.
    googleResponde({ ...perfil, name: "Ana\u0000" })
    const res = await pedirValido()
    expect(res.status).toBe(500)
    expect(await res.text()).toContain('href="/entrar"')
    esperarOAuthLimpo(res)
    expect(cookieDe(res, COOKIE_SESSAO)).toBeUndefined()
    expect(log.mock.calls).toEqual([["Erro inesperado no login", { code: "22021", name: expect.any(String) }]])
    expect(log.mock.calls[0][1]).not.toHaveProperty("message")
    expect(await db.select().from(users)).toEqual([])
  })

  it("com o login desativado responde 404", async () => {
    vi.stubEnv("AUTH_DESATIVADA", "1")
    const res = await pedirValido()
    expect(res.status).toBe(404)
    expect(res.headers.get("cache-control")).toBe("no-store")
  })
})

describe("POST /auth/logout", () => {
  const pedirSaida = (cookie?: string, origem: string | null = ORIGEM) =>
    sair(
      new Request("http://localhost/auth/logout", {
        method: "POST",
        headers: { ...(cookie ? { cookie } : {}), ...(origem ? { origin: origem } : {}) },
      }),
    )

  it.each([
    ["de outra origem", "https://sub.exemplo.com"],
    ["sem Origin", null],
  ])("pedido %s responde 403 e não encerra a sessão", async (_, origem) => {
    const [{ id }] = await db.insert(users).values({ email: perfil.email }).returning()
    const token = await criarSessao(db, id)
    const res = await pedirSaida(`${COOKIE_SESSAO}=${token}`, origem)
    expect(res.status).toBe(403)
    expect(res.headers.getSetCookie()).toEqual([])
    expect((await acessoDaSessao(db, token))?.usuarioId).toBe(id)
  })

  it("encerra a sessão no banco e limpa o cookie", async () => {
    const [{ id }] = await db.insert(users).values({ email: perfil.email }).returning()
    const token = await criarSessao(db, id)
    const res = await pedirSaida(`${COOKIE_SESSAO}=${token}`)
    expect(res.status).toBe(204)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(cookieDe(res, COOKIE_SESSAO)).toBe(`${COOKIE_SESSAO}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`)
    expect(await acessoDaSessao(db, token)).toBeNull()
  })

  it("sem cookie, ou com o login desativado, responde 204", async () => {
    expect((await pedirSaida()).status).toBe(204)
    vi.stubEnv("AUTH_DESATIVADA", "1")
    expect((await pedirSaida(`${COOKIE_SESSAO}=x`)).status).toBe(204)
  })

  it("com o banco fora do ar responde 503 e mantém o cookie", async () => {
    await derrubarBanco()
    const res = await pedirSaida(`${COOKIE_SESSAO}=x`)
    expect(res.status).toBe(503)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it("falha de consulta que não é de conexão responde 500, mantém o cookie e registra só código e nome", async () => {
    const causa = Object.assign(new Error("valor hash-da-sessao"), { code: "42P01", name: "PostgresError" })
    const encerrar = vi.spyOn(db, "update").mockImplementation(() => {
      throw new DrizzleQueryError("update sessoes", ["hash-da-sessao"], causa)
    })
    onTestFinished(() => encerrar.mockRestore())
    const res = await pedirSaida(`${COOKIE_SESSAO}=x`)
    expect(res.status).toBe(500)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(res.headers.getSetCookie()).toEqual([])
    expect(log.mock.calls).toEqual([["Erro inesperado no logout", { code: "42P01", name: "PostgresError" }]])
  })
})
