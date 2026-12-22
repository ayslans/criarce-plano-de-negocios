// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { inspect } from "node:util"
import { sql } from "drizzle-orm"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { chaveMestra } from "@/server/db/schema"
import { criarDbTeste, linhas } from "@/server/db/teste"
import { criarSegredo, derivarChaves, impressaoDaChave } from "../chaves"
import { ChaveMestraError } from "../conta"
import { prepararChaves, prepararLoginDoApp } from "../preparar"

let db: Db
let raiz: string
let dir: string

beforeEach(async () => {
  db = await criarDbTeste()
  raiz = mkdtempSync(join(tmpdir(), "preparo-"))
  dir = join(raiz, "chaves")
})
afterEach(() => rmSync(raiz, { recursive: true, force: true }))

const impressoes = async () => (await db.select().from(chaveMestra)).map((l) => l.impressao)

describe("prepararChaves", () => {
  it("com banco e pasta vazios cria a chave e a impressão, e repetir não muda nada", async () => {
    const chaves = await prepararChaves(db, dir)
    const arquivo = readFileSync(join(dir, "mestra"), "utf8")
    expect(chaves).toEqual(derivarChaves(Buffer.from(arquivo, "hex")))
    expect(readdirSync(dir)).toEqual(["mestra"])
    expect(await impressoes()).toEqual([impressaoDaChave(chaves)])

    expect(await prepararChaves(db, dir)).toEqual(chaves)
    expect(readFileSync(join(dir, "mestra"), "utf8")).toBe(arquivo)
    expect(await impressoes()).toEqual([impressaoDaChave(chaves)])
  })

  it("aproveita a chave que ficou no disco antes de a impressão ser gravada", async () => {
    const mestra = criarSegredo(dir, "mestra")
    expect(await prepararChaves(db, dir)).toEqual(derivarChaves(Buffer.from(mestra, "hex")))
  })

  it("com a impressão no banco e sem o arquivo, lança e não cria nada", async () => {
    await prepararChaves(db, dir)
    rmSync(dir, { recursive: true })
    const erro: unknown = await prepararChaves(db, dir).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ChaveMestraError)
    // Quem lê isto acabou de rodar db:migrar: repetir não resolve.
    expect((erro as Error).message).toMatch(/`mestra`.*Restaure o arquivo do backup.*CHAVES_DIR/)
    expect((erro as Error).message).not.toMatch(/Rode/)
    expect(existsSync(dir)).toBe(false)
  })

  it("com a chave de outro banco, lança e não altera arquivo nem impressão", async () => {
    const antes = [impressaoDaChave(await prepararChaves(db, dir))]
    const outra = "ab".repeat(32)
    writeFileSync(join(dir, "mestra"), outra)
    await expect(prepararChaves(db, dir)).rejects.toThrow(ChaveMestraError)
    expect(readFileSync(join(dir, "mestra"), "utf8")).toBe(outra)
    expect(await impressoes()).toEqual(antes)
  })

  it("arquivo malformado lança sem gravar impressão", async () => {
    criarSegredo(dir, "mestra")
    writeFileSync(join(dir, "mestra"), "curta")
    await expect(prepararChaves(db, dir)).rejects.toThrow("Arquivo de chave inválido: mestra")
    expect(await impressoes()).toEqual([])
  })

  it("execuções simultâneas na mesma pasta terminam com uma chave e uma impressão", async () => {
    const [a, b] = await Promise.all([prepararChaves(db, dir), prepararChaves(db, dir)])
    expect(a).toEqual(b)
    expect(await impressoes()).toEqual([impressaoDaChave(a)])
    expect(readdirSync(dir)).toEqual(["mestra"])
  })

  it("execuções simultâneas em pastas diferentes: só uma cria chave", async () => {
    const pastas = [dir, join(raiz, "outra")]
    const r = await Promise.allSettled(pastas.map((pasta) => prepararChaves(db, pasta)))
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"])
    expect(pastas.filter((pasta) => existsSync(pasta))).toHaveLength(1)
    expect(await impressoes()).toHaveLength(1)
  })
})

describe("prepararLoginDoApp", () => {
  const senhaNoBanco = async () => {
    const [linha] = await linhas<{ senha: string | null }>(db, sql`select rolpassword as senha from pg_authid where rolname = 'criarce_app'`)
    return linha.senha
  }
  const definir = (senha: string | null) => db.execute(sql`alter role criarce_app password ${sql.raw(senha ? `'${senha}'` : "null")}`)

  // O papel é do cluster, e não do banco de teste: a senha volta ao que era.
  let original: string | null | undefined
  beforeEach(async () => {
    if (original === undefined) original = await senhaNoBanco()
    await definir(null)
  })
  afterAll(() => definir(original ?? null))

  it("grava a senha no arquivo e no papel, e repetir mantém o arquivo", async () => {
    await prepararLoginDoApp(db, dir)
    const senha = readFileSync(join(dir, "senha-app"), "utf8")
    expect(await senhaNoBanco()).toMatch(/^SCRAM-SHA-256\$/)
    await prepararLoginDoApp(db, dir)
    expect(readFileSync(join(dir, "senha-app"), "utf8")).toBe(senha)
    expect(readdirSync(dir)).toEqual(["senha-app"])
  })

  it("o comando com a senha não vai para o log do servidor", async () => {
    const consultas: string[] = []
    const observado = Object.create(db, {
      transaction: {
        value: (tarefa: (tx: Db) => Promise<void>) =>
          db.transaction(async (tx) => {
            await tarefa(tx)
            const [linha] = await linhas<{ v: string }>(
              tx,
              sql`select concat_ws(',', current_setting('log_statement'), current_setting('log_min_error_statement'), current_setting('log_min_duration_statement')) as v`,
            )
            consultas.push(linha.v)
          }),
      },
    }) as Db
    await prepararLoginDoApp(observado, dir)
    expect(consultas).toEqual(["none,panic,-1"])
  })

  it("execuções simultâneas não falham", async () => {
    await Promise.all(Array.from({ length: 4 }, () => prepararLoginDoApp(db, dir)))
    expect(await senhaNoBanco()).toMatch(/^SCRAM-SHA-256\$/)
  })

  it("falha sem a senha em nenhuma parte do erro", async () => {
    const senha = criarSegredo(dir, "senha-app")
    const erro: unknown = await db
      .transaction(async (tx) => {
        await tx.execute(sql`grant all on security.chave_mestra to app_agent_rw`)
        await tx.execute(sql`grant set on parameter log_statement, log_min_error_statement, log_min_duration_statement to app_agent_rw`)
        await tx.execute(sql`set local role app_agent_rw`)
        await prepararLoginDoApp(tx, dir)
      })
      .catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(Error)
    expect((erro as Error).message).toContain("42501")
    expect(inspect(erro, { depth: 10, showHidden: true })).not.toContain(senha)
    expect(await senhaNoBanco()).toBeNull()
  })
})
