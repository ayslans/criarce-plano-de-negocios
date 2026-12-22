// @vitest-environment node
import { sql } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { POST as pedirCodigo } from "@/app/auth/email/route"
import { POST as verificar } from "@/app/auth/email/verificar/route"
import type { Db } from "@/server/db/cliente"
import { codigosLogin, sessoes, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { acessoDaSessao } from "../sessoes"

let db: Db
vi.mock("@/server/db/cliente", () => ({ criarDb: () => db }))

const ORIGEM = "http://localhost:3000"
const EMAIL = "ana@exemplo.com"
const env = {
  AUTH_DESATIVADA: "",
  GOOGLE_CLIENT_ID: "cliente-ficticio.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "segredo-ficticio",
  GOOGLE_REDIRECT_URI: `${ORIGEM}/auth/google/callback`,
  DATABASE_URL: "postgres://usuario:senha@localhost:5432/app",
  TOKEN_ENCRYPTION_KEY: "ab".repeat(32),
  SESSION_SECRET: "s".repeat(32),
  APP_FRONTEND_URL: `${ORIGEM}/planos`,
  RESEND_API_KEY: "chave-ficticia",
}

const buscar = vi.fn<typeof fetch>()
const log = vi.spyOn(console, "error")

const post = (rota: (r: Request) => Promise<Response>, corpo: unknown, origin = ORIGEM) =>
  rota(new Request("http://localhost/auth/email", { method: "POST", headers: { origin }, body: JSON.stringify(corpo) }))
const enviado = () => JSON.parse(String(buscar.mock.lastCall![1]!.body))
const codigoEnviado = (): string => /\d{6}/.exec(enviado().text)![0]
const outro = (codigo: string) => String((Number(codigo) + 1) % 1_000_000).padStart(6, "0")

async function receberCodigo(email = EMAIL) {
  expect((await post(pedirCodigo, { email })).status).toBe(204)
  return codigoEnviado()
}
const passar = (intervalo: string) =>
  db.execute(sql`update codigos_login set enviado_em = enviado_em - ${intervalo}::interval, expira_em = expira_em - ${intervalo}::interval, janela_em = janela_em - ${intervalo}::interval`)

beforeEach(async () => {
  db = await criarDbTeste()
  for (const [nome, valor] of Object.entries(env)) vi.stubEnv(nome, valor)
  buscar.mockReset().mockImplementation(async () => Response.json({ id: "envio-1" }))
  vi.stubGlobal("fetch", buscar)
  log.mockReset().mockImplementation(() => {})
})
afterEach(() => {
  const saida = JSON.stringify(log.mock.calls)
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  for (const segredo of [EMAIL, env.RESEND_API_KEY]) expect(saida).not.toContain(segredo)
})

describe("POST /auth/email", () => {
  it("envia o código pelo Resend e guarda só o HMAC", async () => {
    const codigo = await receberCodigo("  Ana@Exemplo.com ")
    const [url, opcoes] = buscar.mock.lastCall!
    expect(url).toBe("https://api.resend.com/emails")
    expect(new Headers(opcoes!.headers).get("authorization")).toBe(`Bearer ${env.RESEND_API_KEY}`)
    expect(opcoes!.signal).toBeInstanceOf(AbortSignal)
    expect(enviado()).toMatchObject({ from: "CriarCE <onboarding@resend.dev>", to: EMAIL, html: expect.stringContaining(codigo) })
    const [linha] = await db.select().from(codigosLogin)
    expect(linha.email).toBe(EMAIL)
    expect(JSON.stringify(linha)).not.toContain(codigo)
    expect(await db.select().from(users)).toEqual([])
  })

  it.each([{ email: "ana" }, { email: `${"a".repeat(250)}@exemplo.com` }, {}, null])("recusa %j sem enviar", async (corpo) => {
    expect((await post(pedirCodigo, corpo)).status).toBe(400)
    expect(buscar).not.toHaveBeenCalled()
  })

  it("só envia de novo depois de um minuto, e o código novo invalida o anterior", async () => {
    const primeiro = await receberCodigo()
    expect((await post(pedirCodigo, { email: EMAIL })).status).toBe(429)
    expect(buscar).toHaveBeenCalledTimes(1)
    await passar("61 seconds")
    const segundo = await receberCodigo()
    if (primeiro !== segundo) expect((await post(verificar, { email: EMAIL, codigo: primeiro })).status).toBe(400)
    expect((await post(verificar, { email: EMAIL, codigo: segundo })).status).toBe(204)
  })

  it("para em cinco envios por hora e volta a enviar na hora seguinte", async () => {
    for (let i = 0; i < 5; i++) {
      await receberCodigo()
      await passar("2 minutes")
    }
    expect((await post(pedirCodigo, { email: EMAIL })).status).toBe(429)
    await passar("1 hour")
    await receberCodigo()
  })

  it("pedidos simultâneos enviam um código só", async () => {
    const respostas = await Promise.all(Array.from({ length: 4 }, () => post(pedirCodigo, { email: EMAIL })))
    expect(respostas.map((r) => r.status).sort()).toEqual([204, 429, 429, 429])
    expect(buscar).toHaveBeenCalledTimes(1)
  })

  it("apaga os códigos vencidos de outras pessoas", async () => {
    await receberCodigo("bia@exemplo.com")
    await passar("2 hours")
    await receberCodigo()
    expect((await db.select().from(codigosLogin)).map((c) => c.email)).toEqual([EMAIL])
  })

  it.each<[string, () => unknown]>([
    ["recusa do Resend", () => buscar.mockResolvedValueOnce(Response.json({ name: "validation_error", statusCode: 403, message: `só para ${EMAIL}` }, { status: 403 }))],
    ["falha de rede", () => buscar.mockRejectedValueOnce(new TypeError(`fetch failed ${EMAIL}`))],
    ["tempo esgotado", () => buscar.mockRejectedValueOnce(new DOMException("tempo", "TimeoutError"))],
  ])("%s responde 500, registra o motivo e deixa tentar de novo", async (_, preparar) => {
    preparar()
    expect((await post(pedirCodigo, { email: EMAIL })).status).toBe(500)
    expect(log).toHaveBeenCalledTimes(1)
    await receberCodigo()
  })
})

describe("POST /auth/email/verificar", () => {
  it("cria o usuário e a sessão, e o código não vale de novo", async () => {
    const codigo = await receberCodigo()
    const res = await post(verificar, { email: "ANA@exemplo.com", codigo: ` ${codigo.slice(0, 3)} ${codigo.slice(3)}` })
    expect(res.status).toBe(204)
    expect(res.headers.get("cache-control")).toBe("no-store")
    const cookie = res.headers.get("set-cookie")!
    expect(cookie).toMatch(/^criarce_sessao=[\w-]+; Path=\/; Max-Age=604800; HttpOnly; SameSite=Lax$/)
    const [usuario] = await db.select().from(users)
    expect([usuario.email, usuario.emailVerified]).toEqual([EMAIL, true])
    expect((await acessoDaSessao(db, cookie.slice("criarce_sessao=".length, cookie.indexOf(";"))))?.usuarioId).toBe(usuario.id)
    expect((await post(verificar, { email: EMAIL, codigo })).status).toBe(400)
  })

  it("quem já entrou com o Google continua na mesma conta, com o nome", async () => {
    const [{ id }] = await db.insert(users).values({ email: EMAIL, emailVerified: true, name: "Ana" }).returning()
    await post(verificar, { email: EMAIL, codigo: await receberCodigo() })
    expect(await db.select({ id: users.id, name: users.name }).from(users)).toEqual([{ id, name: "Ana" }])
    expect((await db.select().from(sessoes)).map((s) => s.userId)).toEqual([id])
  })

  it("depois de cinco erros nem o código certo entra", async () => {
    const codigo = await receberCodigo()
    for (let i = 0; i < 5; i++) expect((await post(verificar, { email: EMAIL, codigo: outro(codigo) })).status).toBe(400)
    const res = await post(verificar, { email: EMAIL, codigo })
    expect(res.status).toBe(400)
    expect(res.headers.getSetCookie()).toEqual([])
    expect(await db.select().from(users)).toEqual([])
  })

  it("código vencido, ou enviado a outro e-mail, não entra", async () => {
    const codigo = await receberCodigo()
    expect((await post(verificar, { email: "bia@exemplo.com", codigo })).status).toBe(400)
    await passar("11 minutes")
    expect((await post(verificar, { email: EMAIL, codigo })).status).toBe(400)
  })

  it("o mesmo código enviado duas vezes ao mesmo tempo abre uma sessão só", async () => {
    const codigo = await receberCodigo()
    const respostas = await Promise.all([1, 2].map(() => post(verificar, { email: EMAIL, codigo })))
    expect(respostas.map((r) => r.status).sort()).toEqual([204, 400])
    expect(await db.select().from(sessoes)).toHaveLength(1)
  })

  it.each(["12345", "1234567", "abcdef", ""])("recusa o formato %j sem contar tentativa", async (codigo) => {
    await receberCodigo()
    expect((await post(verificar, { email: EMAIL, codigo })).status).toBe(400)
    expect((await db.select().from(codigosLogin))[0].tentativas).toBe(0)
  })
})

describe.each([
  ["/auth/email", pedirCodigo],
  ["/auth/email/verificar", verificar],
])("%s", (_, rota) => {
  const corpo = { email: EMAIL, codigo: "123456" }

  it("recusa outra origem", async () => {
    expect((await post(rota, corpo, "https://sub.exemplo.com")).status).toBe(403)
    expect(buscar).not.toHaveBeenCalled()
  })

  it.each([["RESEND_API_KEY", ""], ["AUTH_DESATIVADA", "1"]])("com %s=%j responde 404", async (nome, valor) => {
    vi.stubEnv(nome, valor)
    expect((await post(rota, corpo)).status).toBe(404)
  })

  it("com o banco fora do ar responde 503", async () => {
    const { criarDb } = await vi.importActual<typeof import("@/server/db/cliente")>("@/server/db/cliente")
    db = criarDb("postgres://x:y@127.0.0.1:1/x?connect_timeout=1")
    expect((await post(rota, corpo)).status).toBe(503)
  })
})
