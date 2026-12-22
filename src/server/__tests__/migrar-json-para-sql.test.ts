// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { transacoes } from "@/server/db/schema"
import { CHAVES_TESTE as chaves, criarDbComChave } from "@/server/db/teste"
import { idsDoDiretorio, migrarPlanos } from "@/server/migrar-planos"
import { criarRepositorioArquivo, type PlanRepository } from "@/server/plan-repository"
import { criarRepositorioSql } from "@/server/plan-repository-sql"

describe("migração dos planos em arquivo para o banco", () => {
  let dir: string
  let origem: PlanRepository
  let db: Db
  let destino: PlanRepository

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "planos-"))
    origem = criarRepositorioArquivo(dir)
    db = await criarDbComChave()
    destino = criarRepositorioSql(db, chaves)
  })

  afterEach(() => rm(dir, { recursive: true, force: true }))

  async function origemComDoisPlanos() {
    const a = await origem.criar("A")
    await origem.salvarSecao(a.id, "capa", { ...a.capa, empresa: "Empresa A" })
    const b = await origem.criar("B")
    await origem.salvarSecao(b.id, "avaliacoes", { mercado: "Bom" })
    return [a.id, b.id]
  }

  it("migra os planos preservando id, datas e conteúdo", async () => {
    const ids = await origemComDoisPlanos()
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)).toEqual({ inseridos: 2, atualizados: 0, ignorados: 0, falhas: [] })
    for (const id of ids) expect(await destino.obter(id)).toEqual(await origem.obter(id))
  })

  it("rodar duas vezes não duplica nem altera nada", async () => {
    await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)).toEqual({ inseridos: 0, atualizados: 0, ignorados: 2, falhas: [] })
    expect(await destino.listar()).toHaveLength(2)
  })

  it("não sobrescreve plano editado no banco depois da migração", async () => {
    const [id] = await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)
    const noBanco = await destino.obter(id)
    await destino.salvarSecao(id, "capa", { ...noBanco!.capa, empresa: "Editada no banco" })
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)).toEqual({ inseridos: 0, atualizados: 0, ignorados: 2, falhas: [] })
    expect((await destino.obter(id))?.capa.empresa).toBe("Editada no banco")
  })

  it("atualiza o plano do banco quando a origem é mais nova", async () => {
    const [id] = await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)
    const atual = await origem.obter(id)
    await origem.salvarSecao(id, "capa", { ...atual!.capa, empresa: "Nova" })
    await origem.salvarSecao(id, "avaliacoes", { mercado: "Regular", produto: "Ótimo" })
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)).toEqual({ inseridos: 0, atualizados: 1, ignorados: 1, falhas: [] })
    expect(await destino.obter(id)).toEqual(await origem.obter(id))
  })

  it("importar para a conta de Ana não altera a conta sem-login", async () => {
    const [id] = await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)
    const antes = await destino.obter(id)
    await new Promise((r) => setTimeout(r, 20))
    await origem.salvarSecao(id, "capa", { ...antes!.capa, empresa: "Nova" })
    const ana = { usuarioId: "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11", sessaoHash: "5".repeat(64) }
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves, ana)).toEqual({ inseridos: 2, atualizados: 0, ignorados: 0, falhas: [] })
    expect(await criarRepositorioSql(db, chaves, ana).obter(id)).toEqual(await origem.obter(id))
    expect(await destino.obter(id)).toEqual(antes)
  })

  it("cada importação aceita gera uma transação do ator system", async () => {
    await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)
    const gravadas = await db.select().from(transacoes)
    expect(gravadas).toHaveLength(2)
    for (const t of gravadas) {
      expect(t).toMatchObject({ operation: "plano.importar", actorType: "system", status: "committed" })
      expect(t.idempotencyKey).toMatch(/^importar:[0-9a-f]{64}$/)
    }
  })

  it("arquivo corrompido é reportado com o id e não impede os demais", async () => {
    const [id] = await origemComDoisPlanos()
    await writeFile(join(dir, "quebrado.json"), "{ nao e json", "utf8")
    await writeFile(join(dir, "invalido.json"), JSON.stringify({ id: "invalido", nome: 1 }), "utf8")
    const r = await migrarPlanos(origem, db, await idsDoDiretorio(dir), chaves)
    expect(r).toMatchObject({ inseridos: 2, atualizados: 0, ignorados: 0 })
    expect(r.falhas.map((f) => f.id).sort()).toEqual(["invalido", "quebrado"])
    // O erro do JSON.parse cita um trecho do arquivo.
    expect(JSON.stringify(r.falhas)).not.toContain("nao e json")
    expect(await destino.listar()).toHaveLength(2)
    expect(await destino.obter(id)).toEqual(await origem.obter(id))
    expect(await destino.obter("quebrado")).toBeNull()
  })

  it("diretório inexistente lança erro claro em vez de contagem zero", async () => {
    await expect(idsDoDiretorio(join(dir, "nao-existe"))).rejects.toThrow(/Diretório de planos não encontrado/)
  })
})
