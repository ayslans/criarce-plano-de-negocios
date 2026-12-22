// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/server/db/cliente"
import { planos, users } from "@/server/db/schema"
import { criarDbTeste } from "@/server/db/teste"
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
    db = await criarDbTeste()
    destino = criarRepositorioSql(db)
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
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir))).toEqual({ inseridos: 2, atualizados: 0, ignorados: 0, falhas: [] })
    for (const id of ids) expect(await destino.obter(id)).toEqual(await origem.obter(id))
  })

  it("rodar duas vezes não duplica nem altera nada", async () => {
    await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir))
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir))).toEqual({ inseridos: 0, atualizados: 0, ignorados: 2, falhas: [] })
    expect(await destino.listar()).toHaveLength(2)
  })

  it("não sobrescreve plano editado no banco depois da migração", async () => {
    const [id] = await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir))
    const noBanco = await destino.obter(id)
    await destino.salvarSecao(id, "capa", { ...noBanco!.capa, empresa: "Editada no banco" })
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir))).toEqual({ inseridos: 0, atualizados: 0, ignorados: 2, falhas: [] })
    expect((await destino.obter(id))?.capa.empresa).toBe("Editada no banco")
  })

  it("atualiza o plano do banco quando a origem é mais nova", async () => {
    const [id] = await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir))
    const atual = await origem.obter(id)
    await origem.salvarSecao(id, "capa", { ...atual!.capa, empresa: "Nova" })
    await origem.salvarSecao(id, "avaliacoes", { mercado: "Regular", produto: "Ótimo" })
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir))).toEqual({ inseridos: 0, atualizados: 1, ignorados: 1, falhas: [] })
    expect(await destino.obter(id)).toEqual(await origem.obter(id))
  })

  it("reimportar um plano não apaga nem troca o dono", async () => {
    const [id] = await origemComDoisPlanos()
    await migrarPlanos(origem, db, await idsDoDiretorio(dir))
    const [ana] = await db.insert(users).values({ email: "ana@exemplo.com" }).returning()
    await db.update(planos).set({ usuarioId: ana.id }).where(eq(planos.id, id))
    const atual = await origem.obter(id)
    // Garante uma origem mais nova que o banco: é o caminho que regrava a linha do plano.
    await new Promise((r) => setTimeout(r, 20))
    await origem.salvarSecao(id, "capa", { ...atual!.capa, empresa: "Nova" })
    expect(await migrarPlanos(origem, db, await idsDoDiretorio(dir))).toMatchObject({ atualizados: 1, falhas: [] })
    const [linha] = await db.select().from(planos).where(eq(planos.id, id))
    expect(linha).toMatchObject({ empresa: "Nova", usuarioId: ana.id })
  })

  it("arquivo corrompido é reportado com o id e não impede os demais", async () => {
    const [id] = await origemComDoisPlanos()
    await writeFile(join(dir, "quebrado.json"), "{ nao e json", "utf8")
    await writeFile(join(dir, "invalido.json"), JSON.stringify({ id: "invalido", nome: 1 }), "utf8")
    const r = await migrarPlanos(origem, db, await idsDoDiretorio(dir))
    expect(r).toMatchObject({ inseridos: 2, atualizados: 0, ignorados: 0 })
    expect(r.falhas.map((f) => f.id).sort()).toEqual(["invalido", "quebrado"])
    expect(await destino.listar()).toHaveLength(2)
    expect(await destino.obter(id)).toEqual(await origem.obter(id))
    expect(await destino.obter("quebrado")).toBeNull()
  })

  it("diretório inexistente lança erro claro em vez de contagem zero", async () => {
    await expect(idsDoDiretorio(join(dir, "nao-existe"))).rejects.toThrow(/Diretório de planos não encontrado/)
  })
})
