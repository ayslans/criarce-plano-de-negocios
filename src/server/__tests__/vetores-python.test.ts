// @vitest-environment node
// O que o backend em Python grava, o TypeScript abre. Gerado por `backend/tests/gerar_vetores.py` e `gerar_gravacao.py`.
import { readFileSync } from "node:fs"
import { sql } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { decifrar } from "@/server/auth/cripto"
import { senhaConfere, senhaSchema } from "@/server/auth/senhas"
import { transacoes, versoesEntidade } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
import { criarRepositorioSql } from "@/server/plan-repository-sql"
import { derivarChaves, impressaoDaChave } from "@/server/seguranca/chaves"
import { abrir, abrirJson } from "@/server/seguranca/envelope"

const ler = (nome: string) => JSON.parse(readFileSync(`backend/tests/vetores/${nome}.json`, "utf8"))
const vetores = ler("python")
const chave = Buffer.from(ler("typescript").chaves.cifra, "hex")
const bytes = (base64: string) => Buffer.from(base64, "base64")

describe("vetores do Python", () => {
  it("abre o envelope de texto", () => {
    const { selado, contexto, texto } = vetores.envelope
    expect(texto).toMatch(/ç.*🌵/u)
    expect(abrir(bytes(selado), chave, contexto).toString("utf8")).toBe(texto)
  })

  it("abre o envelope de JSON", () => {
    const { selado, contexto, valor } = vetores.envelopeJson
    expect(valor.nome).toMatch(/ç.*🚀/u)
    expect(abrirJson(bytes(selado), chave, contexto)).toEqual(valor)
  })

  it("decifra o token", () => {
    expect(decifrar(vetores.tokenCifrado.selado, chave)).toBe(vetores.tokenCifrado.texto)
  })

  it("confere a senha", async () => {
    const { senha, selado } = vetores.senha
    expect(await senhaConfere(senhaSchema.parse(senha), selado)).toBe(true)
    expect(await senhaConfere(senhaSchema.parse(`${senha}x`), selado)).toBe(false)
  })
})

it("abre, reconhece e regrava o plano gravado pelo repositório em Python", async () => {
  const { mestra, acesso, criado, secoes, tabelas } = ler("gravacao-python")
  const chaves = derivarChaves(Buffer.from(mestra, "hex"))
  const db = await criarDbTeste()
  await db.execute(sql`insert into security.chave_mestra (impressao) values (${impressaoDaChave(chaves)})`)
  for (const [nome, linhas] of Object.entries(tabelas)) {
    const tabela = sql.raw(nome)
    await db.execute(sql`insert into ${tabela} select * from jsonb_populate_recordset(null::${tabela}, ${JSON.stringify(linhas)}::text::jsonb)`)
  }
  const repo = criarRepositorioSql(db, chaves, acesso)
  const { id } = criado.resposta
  const ultima = secoes.at(-1)
  expect(await repo.obter(id)).toEqual(ultima.resposta)

  // Um hash de pedido diferente do calculado pelo Python daria 409.
  expect(await repo.criar(criado.nome, criado.chave)).toEqual(criado.resposta)
  for (const { secao, dados, chave, resposta } of secoes) expect(await repo.salvarSecao(id, secao, dados, chave)).toEqual(resposta)
  expect(await db.select().from(transacoes)).toHaveLength(4)

  // O mesmo conteúdo precisa dar a impressão que o Python calculou.
  await repo.salvarSecao(id, ultima.secao, ultima.dados)
  const versoes = (await db.select().from(versoesEntidade)).sort((a, b) => a.version - b.version)
  expect(versoes.map((v) => v.version)).toEqual([1, 2, 3, 4, 5])
  expect(versoes[4].canonicalFingerprint).toBe(versoes[3].canonicalFingerprint)
})
