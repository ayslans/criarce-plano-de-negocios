// @vitest-environment node
import { DrizzleQueryError } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { GET as abrir } from "@/app/api/plans/[id]/route"
import { PATCH as salvar } from "@/app/api/plans/[id]/sections/[section]/route"
import { GET as listar, POST as criar } from "@/app/api/plans/route"
import type { Db } from "@/server/db/cliente"
import { planoAlteracoes, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { comUsuario } from "../com-usuario"
import { COOKIE_SESSAO } from "../cookies"
import { hashToken } from "../cripto"
import { criarSessao, encerrarSessao, type Acesso } from "../sessoes"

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
const tarefa = vi.fn(async (acesso: Acesso | null) => Response.json({ acesso }))

const pedido = (token?: string, init: RequestInit = {}) =>
  new Request("http://localhost/api/plans", { ...init, headers: token ? { cookie: `outro=1; ${COOKIE_SESSAO}=${token}` } : {} })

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

  it("com sessão, a tarefa recebe o id do usuário e o hash da sessão", async () => {
    const { id, token } = await entrar("ana@exemplo.com")
    const res = await comUsuario(pedido(token), tarefa)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ acesso: { usuarioId: id, sessaoHash: hashToken(token) } })
  })

  it("com o login desativado, a tarefa recebe null", async () => {
    vi.stubEnv("AUTH_DESATIVADA", "1")
    expect(await (await comUsuario(pedido(), tarefa)).json()).toEqual({ acesso: null })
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

  it("sair e entrar de novo traz o plano de volta, com hash novo e sem expor nenhum hash", async () => {
    const { id: usuarioId, token } = await entrar("ana@exemplo.com")
    const respostas = [await criar(pedido(token, corpo({ nome: "Da Ana" }, "POST")))]
    const criado = await respostas[0].clone().json()
    await encerrarSessao(db, token)
    expect((await listar(pedido(token))).status).toBe(401)
    expect((await salvar(pedido(token, corpo(criado.capa, "PATCH")), ctx(criado.id))).status).toBe(401)

    const novo = await criarSessao(db, usuarioId)
    respostas.push(await listar(pedido(novo)), await salvar(pedido(novo, corpo({ ...criado.capa, empresa: "Nova" }, "PATCH")), ctx(criado.id)))
    expect((await respostas[1].clone().json()).map((p: { id: string }) => p.id)).toEqual([criado.id])
    expect(respostas.map((r) => r.status)).toEqual([201, 200, 200])
    const historico = await db.select().from(planoAlteracoes).orderBy(planoAlteracoes.id)
    expect(historico.map((a) => [a.secao, a.sessaoHash])).toEqual([["criacao", hashToken(token)], ["capa", hashToken(novo)]])
    for (const r of respostas) {
      const texto = await r.text()
      for (const t of [token, novo]) expect(texto).not.toContain(hashToken(t))
    }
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
