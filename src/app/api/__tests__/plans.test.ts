import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MESTRA_TESTE } from "@/server/db/teste"

vi.mock("next/server", () => ({ connection: async () => {} }))

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "criarce-api-"))
  process.env.PLANS_DIR = dir
  vi.stubEnv("AUTH_DESATIVADA", "1")
  vi.resetModules()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(dir, { recursive: true, force: true })
})

const listar = () => new Request("http://localhost/api/plans")

// A origem do app (APP_FRONTEND_URL nos testes com login): escritas de outra origem são recusadas.
const ORIGEM = "http://localhost:3000"
const json = (corpo: unknown, method = "POST") =>
  new Request("http://localhost/api", { method, body: JSON.stringify(corpo), headers: { "content-type": "application/json", origin: ORIGEM } })
const cabecalhos = (chave: string | null = crypto.randomUUID()): HeadersInit => ({
  "content-type": "application/json",
  ...(chave === null ? {} : { "idempotency-key": chave }),
})
const json = (corpo: unknown, method = "POST", chave?: string | null) =>
  new Request("http://localhost/api", { method, body: JSON.stringify(corpo), headers: cabecalhos(chave) })
const ctx = (id: string, section = "") => ({ params: Promise.resolve({ id, section }) })

async function rotas() {
  const colecao = await import("@/app/api/plans/route")
  const item = await import("@/app/api/plans/[id]/route")
  const secao = await import("@/app/api/plans/[id]/sections/[section]/route")
  return { colecao, item, secao }
}

describe("rotas de planos", () => {
  it("POST cria (201) e GET lista", async () => {
    const { colecao } = await rotas()
    const res = await colecao.POST(json({ nome: "Padaria" }))
    expect(res.status).toBe(201)
    const plano = await res.json()
    const lista = await (await colecao.GET(listar())).json()
    expect(lista.map((p: { id: string }) => p.id)).toContain(plano.id)
  })

  it("GET /:id devolve 404 para inexistente e para id com path traversal", async () => {
    const { item } = await rotas()
    expect((await item.GET(new Request("http://x"), ctx("inexistente"))).status).toBe(404)
    expect((await item.GET(new Request("http://x"), ctx("..%2Fsegredo"))).status).toBe(404)
    expect((await item.GET(new Request("http://x"), ctx("../segredo"))).status).toBe(404)
  })

  it("PATCH com corpo inválido devolve 400 com issues", async () => {
    const { colecao, secao } = await rotas()
    const plano = await (await colecao.POST(json({ nome: "A" }))).json()
    const res = await secao.PATCH(json({ empresa: 42 }, "PATCH"), ctx(plano.id, "capa"))
    expect(res.status).toBe(400)
    expect((await res.json()).issues.length).toBeGreaterThan(0)
  })

  it("PATCH com JSON malformado devolve 400", async () => {
    const { colecao, secao } = await rotas()
    const plano = await (await colecao.POST(json({ nome: "A" }))).json()
    const req = new Request("http://x", { method: "PATCH", body: "{nao-json", headers: { origin: ORIGEM } })
    const req = new Request("http://x", { method: "PATCH", body: "{nao-json", headers: cabecalhos() })
    expect((await secao.PATCH(req, ctx(plano.id, "capa"))).status).toBe(400)
  })

  it("PATCH em seção desconhecida ou plano inexistente devolve 404", async () => {
    const { colecao, secao } = await rotas()
    const plano = await (await colecao.POST(json({ nome: "A" }))).json()
    expect((await secao.PATCH(json({}, "PATCH"), ctx(plano.id, "xyz"))).status).toBe(404)
    expect((await secao.PATCH(json({}, "PATCH"), ctx("nao-existe", "capa"))).status).toBe(404)
    expect((await secao.PATCH(json({}, "PATCH"), ctx("../x", "capa"))).status).toBe(404)
  })

  it("PATCH válido devolve 200 e o GET seguinte reflete a mudança", async () => {
    const { colecao, item, secao } = await rotas()
    const plano = await (await colecao.POST(json({ nome: "A" }))).json()
    const res = await secao.PATCH(json({ ...plano.capa, empresa: "Padaria Sol" }, "PATCH"), ctx(plano.id, "capa"))
    expect(res.status).toBe(200)
    expect((await res.json()).capa.empresa).toBe("Padaria Sol")
    const lido = await (await item.GET(new Request("http://x"), ctx(plano.id))).json()
    expect(lido.capa.empresa).toBe("Padaria Sol")
  })

  it("PATCH aceita a chave avaliacoes", async () => {
    const { colecao, secao } = await rotas()
    const plano = await (await colecao.POST(json({ nome: "A" }))).json()
    const res = await secao.PATCH(json({ mercado: "Bom" }, "PATCH"), ctx(plano.id, "avaliacoes"))
    expect(res.status).toBe(200)
    expect((await res.json()).avaliacoes).toEqual({ mercado: "Bom" })
  })

  it.each([null, "a".repeat(15)])("POST e PATCH com a Idempotency-Key %s devolvem 400 citando o cabeçalho", async (chave) => {
    const { colecao, item, secao } = await rotas()
    const plano = await (await colecao.POST(json({ nome: "A" }))).json()
    const respostas = [
      await colecao.POST(json({ nome: "B" }, "POST", chave)),
      await secao.PATCH(json({ ...plano.capa, empresa: "Nova" }, "PATCH", chave), ctx(plano.id, "capa")),
    ]
    for (const res of respostas) {
      expect(res.status).toBe(400)
      expect((await res.json()).erro).toContain("Idempotency-Key")
    }
    expect(await (await colecao.GET(listar())).json()).toHaveLength(1)
    expect(await (await item.GET(new Request("http://x"), ctx(plano.id))).json()).toEqual(plano)
  })
})

describe("banco indisponível", () => {
  const urlAnterior = process.env.DATABASE_URL
  let dirChaves: string
  beforeEach(async () => {
    dirChaves = await mkdtemp(join(tmpdir(), "criarce-chaves-"))
    await writeFile(join(dirChaves, "mestra"), MESTRA_TESTE)
    vi.stubEnv("CHAVES_DIR", dirChaves)
  })
  afterEach(async () => {
    await rm(dirChaves, { recursive: true, force: true })
    if (urlAnterior === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = urlAnterior
  })

  it("responde 503 com mensagem clara nas três rotas", async () => {
    process.env.DATABASE_URL = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"
    const { colecao, item, secao } = await rotas()
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const esperado = { erro: "Banco de dados indisponível. Tente novamente em instantes." }
    const respostas = [
      await colecao.GET(listar()),
      await colecao.POST(json({ nome: "A" })),
      await item.GET(new Request("http://x"), ctx("abc")),
      await secao.PATCH(json({ empresa: "X" }, "PATCH"), ctx("abc", "capa")),
    ]
    for (const res of respostas) {
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual(esperado)
    }
    expect(await readdir(dir)).toEqual([])
    expect(log).toHaveBeenCalledTimes(4)
    expect(log).toHaveBeenCalledWith("Banco de dados indisponível", { code: "ECONNREFUSED", message: expect.any(String) })
    log.mockRestore()
  })
})
describe("login ativo", () => {
  beforeEach(() => {
    const env = {
      AUTH_DESATIVADA: "",
      GOOGLE_CLIENT_ID: "cliente-ficticio.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "segredo-ficticio",
      GOOGLE_REDIRECT_URI: "http://localhost:3000/auth/google/callback",
      DATABASE_URL: "postgres://x:y@127.0.0.1:1/x?connect_timeout=1",
      TOKEN_ENCRYPTION_KEY: "ab".repeat(32),
      SESSION_SECRET: "s".repeat(32),
      APP_FRONTEND_URL: "http://localhost:3000/planos",
    }
    for (const [nome, valor] of Object.entries(env)) vi.stubEnv(nome, valor)
  })

  // O banco é inalcançável: responder 401, e não 503, prova que nada foi consultado.
  it("sem cookie, as quatro operações respondem 401", async () => {
    const { colecao, item, secao } = await rotas()
    const respostas = [
      await colecao.GET(listar()),
      await colecao.POST(json({ nome: "A" })),
      await item.GET(new Request("http://x"), ctx("abc")),
      await secao.PATCH(json({ empresa: "X" }, "PATCH"), ctx("abc", "capa")),
    ]
    for (const res of respostas) {
      expect(res.status).toBe(401)
      expect(await res.json()).toEqual({ erro: "Entre para continuar." })
    }
  })

  it("sem cookie, o 401 vem antes de qualquer resposta sobre o plano ou o corpo", async () => {
    const { colecao, secao } = await rotas()
    const malformado = () => new Request("http://x", { method: "PATCH", body: "{nao-json", headers: { origin: ORIGEM } })
    const respostas = [
      await colecao.POST(json({})),
      await secao.PATCH(malformado(), ctx("abc", "capa")),
      await secao.PATCH(json({ empresa: 42 }, "PATCH"), ctx("abc", "capa")),
      await secao.PATCH(json({}, "PATCH"), ctx("abc", "xyz")),
      await secao.PATCH(json({}, "PATCH"), ctx("../x", "capa")),
    ]
    expect(respostas.map((r) => r.status)).toEqual([401, 401, 401, 401, 401])
  })

  it("escrita de outra origem responde 403 antes de qualquer consulta", async () => {
    const { colecao } = await rotas()
    const deFora = new Request("http://localhost/api", { method: "POST", body: "{}", headers: { origin: "https://sub.exemplo.com" } })
    const res = await colecao.POST(deFora)
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ erro: "Origem não permitida." })
  })
})
