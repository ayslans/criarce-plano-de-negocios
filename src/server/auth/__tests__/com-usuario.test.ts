// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { asc, DrizzleQueryError } from "drizzle-orm"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { GET as abrir } from "@/app/api/plans/[id]/route"
import { PATCH as salvar } from "@/app/api/plans/[id]/sections/[section]/route"
import { GET as listar, POST as criar } from "@/app/api/plans/route"
import type { Db } from "@/server/db/cliente"
import { acoesAuditadas, chaveMestra, chavesIdempotencia, contas, entidades, transacoes, users } from "@/server/db/schema"
import { CHAVES_TESTE, criarDbComChave, MESTRA_TESTE } from "@/server/db/teste"
import { ErroOperacional } from "@/server/erro-operacional"
import { abrirConta } from "@/server/seguranca/conta"
import { selarJson } from "@/server/seguranca/envelope"
import { comUsuario } from "../com-usuario"
import { nomeDoCookie } from "../cookies"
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

const ORIGEM = "http://localhost:3000"
const pedido = (token?: string, init: RequestInit = {}, origem: string | null = ORIGEM) =>
  new Request("http://localhost/api/plans", {
    ...init,
    headers: { ...(token ? { cookie: `outro=1; ${nomeDoCookie("sessao", false)}=${token}` } : {}), ...(origem ? { origin: origem } : {}) },
  })
const pedido = (token?: string, init: RequestInit = {}, chave: string = crypto.randomUUID()) => {
  const cookie = token ? { cookie: `outro=1; ${COOKIE_SESSAO}=${token}` } : undefined
  return new Request("http://localhost/api/plans", { ...init, headers: { "idempotency-key": chave, ...cookie } })
}

async function entrar(email: string) {
  const [{ id }] = await db.insert(users).values({ email }).returning()
  return { id, token: await criarSessao(db, id) }
}

let dirChaves: string
beforeAll(async () => {
  dirChaves = await mkdtemp(join(tmpdir(), "criarce-chaves-"))
  await writeFile(join(dirChaves, "mestra"), MESTRA_TESTE)
})
afterAll(() => rm(dirChaves, { recursive: true, force: true }))

beforeEach(async () => {
  db = await criarDbComChave()
  vi.stubEnv("CHAVES_DIR", dirChaves)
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

  it("erro operacional na leitura da sessão leva a causa ao log, e não à resposta", async () => {
    const select = vi.spyOn(db, "select").mockImplementation(() => {
      throw new ErroOperacional("Falta a senha do login criarce_app.")
    })
    onTestFinished(() => select.mockRestore())
    const res = await comUsuario(pedido("qualquer"), tarefa)
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ erro: "Não foi possível confirmar seu acesso. Tente novamente em instantes." })
    expect(log.mock.calls).toEqual([
      ["Erro inesperado ao ler a sessão", { code: undefined, name: "ErroOperacional", message: "Falta a senha do login criarce_app." }],
    ])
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
    const historico = await db.select().from(transacoes).orderBy(asc(transacoes.createdAt))
    expect(historico.map((t) => [t.operation, t.actorId])).toEqual([["plano.criar", hashToken(token)], ["plano.salvar_secao", hashToken(novo)]])
    for (const r of respostas) {
      const texto = await r.text()
      for (const t of [token, novo]) expect(texto).not.toContain(hashToken(t))
    }
  })

  it.each([
    ["criar", (token: string) => criar(pedido(token, corpo({ nome: "Plano sigiloso" }, "POST")))],
    ["salvar", (token: string) => salvar(pedido(token, corpo({ empresa: "Plano sigiloso" }, "PATCH")), ctx("abc"))],
  ])("falha de consulta ao %s responde 500 sem levar o plano ao log", async (_, gravar) => {
    const { token } = await entrar("ana@exemplo.com")
    const causa = Object.assign(new Error("valor Plano sigiloso"), { code: "22021", name: "PostgresError" })
    const transacao = vi.spyOn(db, "transaction").mockRejectedValue(new DrizzleQueryError("insert", ["Plano sigiloso"], causa))
    onTestFinished(() => transacao.mockRestore())
    const res = await gravar(token)
    expect(res.status).toBe(500)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ erro: "Não foi possível concluir a operação. Tente novamente em instantes." })
    expect(log.mock.calls).toEqual([["Erro inesperado na consulta ao banco", { code: "22021", name: "PostgresError" }]])
  })

  it("plano gravado fora do formato responde 500 sem levar as chaves de avaliacoes ao log", async () => {
    const { id: usuarioId, token } = await entrar("ana@exemplo.com")
    const plano = await (await criar(pedido(token, corpo({ nome: "Da Ana" }, "POST")))).json()
    const { accountHash, dek } = await abrirConta(db, CHAVES_TESTE, { usuarioId, sessaoHash: hashToken(token) })
    const [{ naturalKeyHash }] = await db.select().from(entidades)
    const invalido = { ...plano, avaliacoes: { "Maria, CPF 123": "Péssimo" } }
    await db.update(entidades).set({ piiEnvelope: selarJson(invalido, dek, `${accountHash}|${naturalKeyHash}|1`) })
    expect(await resposta(await abrir(pedido(token), ctx(plano.id)))).toEqual({
      status: 500,
      corpo: { erro: "Não foi possível concluir a operação. Tente novamente em instantes." },
    })
    expect(log.mock.calls).toEqual([["Plano gravado fora do formato", { code: undefined, name: "ZodError" }]])
  })

  it("reenviar o POST com a mesma chave devolve o mesmo plano; outro conteúdo devolve 409", async () => {
    const { token } = await entrar("ana@exemplo.com")
    const enviar = async (nome: string) => resposta(await criar(pedido(token, corpo({ nome }, "POST"), "chave-de-teste-0001")))
    const primeira = await enviar("Padaria")
    expect(primeira.status).toBe(201)
    expect(await enviar("Padaria")).toEqual(primeira)
    expect(await enviar("Oficina")).toEqual({ status: 409, corpo: { erro: expect.any(String) } })
    expect(await (await listar(pedido(token))).json()).toHaveLength(1)
  })

  it("gravação em andamento com a mesma chave responde 409 com Retry-After", async () => {
    const { token } = await entrar("ana@exemplo.com")
    const enviar = () => criar(pedido(token, corpo({ nome: "Padaria" }, "POST"), "chave-de-teste-0001"))
    await enviar()
    await db.update(chavesIdempotencia).set({ state: "processing", lockedUntil: new Date(Date.now() + 60_000) })
    const res = await enviar()
    expect(res.status).toBe(409)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0)
    expect(Number(res.headers.get("retry-after"))).toBeLessThanOrEqual(120)
  })

  it("gravação que aguarda aprovação responde 202, sem o plano", async () => {
    const { token } = await entrar("ana@exemplo.com")
    const enviar = () => criar(pedido(token, corpo({ nome: "Padaria" }, "POST"), "chave-de-teste-0001"))
    await enviar()
    await db.update(chavesIdempotencia).set({ state: "awaiting_approval" })
    const res = await enviar()
    expect(res.headers.get("retry-after")).toBeNull()
    expect(await resposta(res)).toEqual({ status: 202, corpo: { erro: expect.any(String) } })
  })

  it("chave que esgotou as tentativas responde 409, e o plano inexistente repete o 404", async () => {
    const { token } = await entrar("ana@exemplo.com")
    const enviar = () => salvar(pedido(token, corpo({ empresa: "X" }, "PATCH"), "chave-de-teste-0001"), ctx("nao-existe"))
    const primeira = await resposta(await enviar())
    expect(primeira).toEqual({ status: 404, corpo: { erro: "Plano não encontrado" } })
    expect(await resposta(await enviar())).toEqual(primeira)
    await db.update(chavesIdempotencia).set({ state: "failed_retryable", attemptCount: 5 })
    expect((await enviar()).status).toBe(409)
    expect((await enviar()).status).toBe(409)
  })

  it("corpo inválido responde 400 e fica na auditoria, sem o conteúdo", async () => {
    const { token } = await entrar("ana@exemplo.com")
    const respostas = [
      await criar(pedido(token, corpo({ nome: "" }, "POST"))),
      await salvar(pedido(token, { method: "PATCH", body: "{sigiloso" }), ctx("abc")),
      await salvar(pedido(token, corpo({ empresa: ["sigiloso"] }, "PATCH")), ctx("abc")),
    ]
    expect(respostas.map((r) => r.status)).toEqual([400, 400, 400])
    const auditoria = await db.select().from(acoesAuditadas).orderBy(asc(acoesAuditadas.createdAt))
    expect(auditoria.map((a) => [a.actionName, a.outcome, a.metadata])).toEqual([
      ["plano.criar", "denied", { motivo: "corpo_invalido" }],
      ["plano.salvar_secao", "denied", { motivo: "corpo_invalido" }],
      ["plano.salvar_secao", "denied", { motivo: "corpo_invalido" }],
    ])
    expect(await db.select().from(transacoes)).toEqual([])
  })

  it("conta inativa responde 403 e nenhum plano sai", async () => {
    const { token } = await entrar("ana@exemplo.com")
    await criar(pedido(token, corpo({ nome: "Padaria" }, "POST")))
    await db.update(contas).set({ status: "suspended" })
    expect(await resposta(await listar(pedido(token)))).toEqual({ status: 403, corpo: { erro: expect.any(String) } })
    expect((await criar(pedido(token, corpo({ nome: "B" }, "POST")))).status).toBe(403)
  })

  it("banco sem a impressão da chave responde 500 genérico, com a causa só no log", async () => {
    const { token } = await entrar("ana@exemplo.com")
    await db.delete(chaveMestra)
    // No Postgres real o `db` é o mesmo entre testes, e a conferência já aprovada fica memorizada nele.
    db = Object.create(db) as Db
    const res = await resposta(await listar(pedido(token)))
    expect(res).toEqual({ status: 500, corpo: { erro: "Não foi possível concluir a operação. Tente novamente em instantes." } })
    expect(log.mock.calls).toEqual([["Chave mestra recusada", { code: undefined, message: expect.stringContaining("npm run db:migrar") }]])
  })
})
