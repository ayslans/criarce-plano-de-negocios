// @vitest-environment node
import { DrizzleQueryError } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { GET as abrir } from "@/app/api/plans/[id]/route"
import { PATCH as salvar } from "@/app/api/plans/[id]/sections/[section]/route"
import { GET as listar, POST as criar } from "@/app/api/plans/route"
import type { Db } from "@/server/db/cliente"
import { users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { comUsuario } from "../com-usuario"
import { nomeDoCookie } from "../cookies"
import { hashToken } from "../cripto"
import { criarSessao } from "../sessoes"

let db: Db
vi.mock("@/server/db/cliente", () => ({ criarDb: () => db }))
vi.mock("next/server", () => ({ connection: async () => {} }))

const env = {
  AUTH_DESATIVADA: "",
  GOOGLE_CLIENT_ID: "cliente-ficticio.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "segredo-ficticio",
  GOOGLE_REDIRECT_URI: "http://localhost:3000/auth/google/callback",
  DATABASE_URL: "postgres://usuario:senha@localhost:5432/app",
  TOKEN_ENCRYPTION_KEY: "ab".repeat(32),
  SESSION_SECRET: "s".repeat(32),
  APP_FRONTEND_URL: "http://localhost:3000/planos",
}

const log = vi.spyOn(console, "error")
const tarefa = vi.fn(async (usuarioId: string | null) => Response.json({ usuarioId }))

const ORIGEM = "http://localhost:3000"
const pedido = (token?: string, init: RequestInit = {}, origem: string | null = ORIGEM) =>
  new Request("http://localhost/api/plans", {
    ...init,
    headers: { ...(token ? { cookie: `outro=1; ${nomeDoCookie("sessao", false)}=${token}` } : {}), ...(origem ? { origin: origem } : {}) },
  })

async function entrar(email: string) {
  const [{ id }] = await db.insert(users).values({ email }).returning()
  return { id, token: await criarSessao(db, id) }
}

beforeEach(async () => {
  db = await criarDbTeste()
  for (const [nome, valor] of Object.entries(env)) vi.stubEnv(nome, valor)
  tarefa.mockClear()
  log.mockReset().mockImplementation(() => {})
})
afterEach(() => vi.unstubAllEnvs())

describe("comUsuario", () => {
  it.each([undefined, "token-desconhecido"])("com o token %s responde 401 e não roda a tarefa", async (token) => {
    const res = await comUsuario(pedido(token), tarefa)
    expect(res.status).toBe(401)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ erro: "Entre para continuar." })
    expect(tarefa).not.toHaveBeenCalled()
  })

  it("com sessão, a tarefa recebe o id do usuário", async () => {
    const { id, token } = await entrar("ana@exemplo.com")
    const res = await comUsuario(pedido(token), tarefa)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ usuarioId: id })
  })

  it.each([
    ["de outra origem", "https://sub.exemplo.com"],
    ["sem Origin", null],
  ])("escrita %s responde 403 e não roda a tarefa", async (_, origem) => {
    const { token } = await entrar("ana@exemplo.com")
    for (const method of ["POST", "PATCH", "DELETE"]) {
      const res = await comUsuario(pedido(token, { method }, origem), tarefa)
      expect(res.status).toBe(403)
      expect(res.headers.get("cache-control")).toBe("no-store")
    }
    expect(tarefa).not.toHaveBeenCalled()
  })

  it("leitura não exige Origin", async () => {
    const { id, token } = await entrar("ana@exemplo.com")
    expect(await (await comUsuario(pedido(token, {}, null), tarefa)).json()).toEqual({ usuarioId: id })
  })

  it("com o login desativado, a tarefa recebe null", async () => {
    vi.stubEnv("AUTH_DESATIVADA", "1")
    expect(await (await comUsuario(pedido(), tarefa)).json()).toEqual({ usuarioId: null })
  })

  it("com o banco inalcançável responde 503 e não roda a tarefa", async () => {
    const { criarDb } = await vi.importActual<typeof import("@/server/db/cliente")>("@/server/db/cliente")
    db = criarDb("postgres://x:y@127.0.0.1:1/x?connect_timeout=1")
    const res = await comUsuario(pedido("qualquer"), tarefa)
    expect(res.status).toBe(503)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(tarefa).not.toHaveBeenCalled()
  })

  it("falha na leitura da sessão responde 500 sem levar o hash do token ao log", async () => {
    const hash = hashToken("qualquer")
    const causa = Object.assign(new Error(`valor ${hash}`), { code: "42P01", name: "PostgresError" })
    // No Postgres real o `db` é o mesmo entre testes: o spy precisa ser desfeito.
    const select = vi.spyOn(db, "select").mockImplementation(() => {
      throw new DrizzleQueryError("select from sessoes", [hash], causa)
    })
    onTestFinished(() => select.mockRestore())
    const res = await comUsuario(pedido("qualquer"), tarefa)
    expect(res.status).toBe(500)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ erro: "Não foi possível confirmar seu acesso. Tente novamente em instantes." })
    expect(tarefa).not.toHaveBeenCalled()
    expect(log.mock.calls).toEqual([["Erro inesperado ao ler a sessão", { code: "42P01", name: "PostgresError" }]])
  })

  it("erro da própria tarefa continua se propagando", async () => {
    const { token } = await entrar("ana@exemplo.com")
    await expect(comUsuario(pedido(token), async () => Promise.reject(new Error("falha da tarefa")))).rejects.toThrow("falha da tarefa")
  })
})

describe("API de planos com login", () => {
  const ctx = (id: string, section = "capa") => ({ params: Promise.resolve({ id, section }) })
  const corpo = (dados: unknown, method: string) => ({ method, body: JSON.stringify(dados) })
  const resposta = async (res: Response) => ({ status: res.status, corpo: await res.json() })

  it("o plano de outra pessoa responde igual a um inexistente e não muda", async () => {
    const ana = await entrar("ana@exemplo.com")
    const bia = await entrar("bia@exemplo.com")
    const criado = await (await criar(pedido(ana.token, corpo({ nome: "Da Ana" }, "POST")))).json()

    expect(await (await listar(pedido(bia.token))).json()).toEqual([])
    const lista = await (await listar(pedido(ana.token))).json()
    expect(lista.map((p: { id: string }) => p.id)).toEqual([criado.id])

    const inexistente = { status: 404, corpo: { erro: "Plano não encontrado" } }
    for (const id of [criado.id, "nao-existe"]) {
      expect(await resposta(await abrir(pedido(bia.token), ctx(id)))).toEqual(inexistente)
      const capa = pedido(bia.token, corpo({ ...criado.capa, empresa: "Invadida" }, "PATCH"))
      expect(await resposta(await salvar(capa, ctx(id)))).toEqual(inexistente)
      const avaliacoes = pedido(bia.token, corpo({ mercado: "Bom" }, "PATCH"))
      expect(await resposta(await salvar(avaliacoes, ctx(id, "avaliacoes")))).toEqual(inexistente)
    }
    expect(await (await abrir(pedido(ana.token), ctx(criado.id))).json()).toEqual(criado)
  })
  it.each([
    ["criar", "22021", (token: string) => criar(pedido(token, corpo({ nome: "Plano sigiloso\u0000" }, "POST")))],
    [
      "salvar",
      "22P05",
      async (token: string) => {
        const plano = await (await criar(pedido(token, corpo({ nome: "A" }, "POST")))).json()
        return salvar(pedido(token, corpo({ ...plano.capa, empresa: "Plano sigiloso\u0000" }, "PATCH")), ctx(plano.id))
      },
    ],
  ])("falha de consulta ao %s responde 500 sem levar o plano ao log", async (_, code, gravar) => {
    // O Postgres recusa o byte nulo: é uma falha de consulta real, com o plano nos parâmetros.
    const res = await gravar((await entrar("ana@exemplo.com")).token)
    expect(res.status).toBe(500)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ erro: "Não foi possível concluir a operação. Tente novamente em instantes." })
    expect(log.mock.calls).toEqual([["Erro inesperado na consulta ao banco", { code, name: expect.any(String) }]])
    expect(JSON.stringify(log.mock.calls)).not.toContain("sigiloso")
  })
})
