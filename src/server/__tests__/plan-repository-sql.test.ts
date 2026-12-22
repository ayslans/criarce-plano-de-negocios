// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { and, eq, sql } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import type { Db } from "@/server/db/cliente"
import { criarDbTeste } from "@/server/db/teste"
import { planos, planoSecoes, users } from "@/server/db/schema"
import { criarRepositorioArquivo, type PlanRepository } from "@/server/plan-repository"
import { criarRepositorioSql } from "@/server/plan-repository-sql"
import type { BusinessPlan } from "@/types/business-plan"
import { contratoRepositorio } from "./contrato-repositorio"

contratoRepositorio("sql", async () => criarRepositorioSql(await criarDbTeste()))

describe("repositório de planos em SQL", () => {
  let db: Db
  let repo: PlanRepository

  beforeEach(async () => {
    db = await criarDbTeste()
    repo = criarRepositorioSql(db)
  })

  it("capa e sumário salvos ao mesmo tempo: nenhum se perde e o plano fica com o maior horário", async () => {
    const criado = await repo.criar("A")
    const [comCapa, comSumario] = await Promise.all([
      repo.salvarSecao(criado.id, "capa", { ...criado.capa, empresa: "Empresa" }),
      repo.salvarSecao(criado.id, "sumario", { ...criado.sumario, setor: "Setor" }),
    ])
    const lido = await repo.obter(criado.id)
    expect(lido?.capa.empresa).toBe("Empresa")
    expect(lido?.sumario.setor).toBe("Setor")
    const maior = [comCapa.atualizadoEm, comSumario.atualizadoEm].sort().at(-1)
    expect(lido?.atualizadoEm).toBe(maior)
    expect((await repo.listar())[0]).toEqual({ id: criado.id, nome: "Empresa", atualizadoEm: maior })
  })

  it("grava a seção como objeto jsonb, não como texto", async () => {
    const criado = await repo.criar("Json")
    await repo.salvarSecao(criado.id, "capa", { ...criado.capa, empresa: "Empresa" })
    const [linha] = await db
      .select({ tipo: sql<string>`jsonb_typeof(${planoSecoes.dados})` })
      .from(planoSecoes)
      .where(and(eq(planoSecoes.planoId, criado.id), eq(planoSecoes.secao, "capa")))
    expect(linha?.tipo).toBe("object")
  })

  it("plano antigo sem a seção marketing gravada recebe os padrões do schema", async () => {
    const criado = await repo.criar("Antigo")
    await db.delete(planoSecoes).where(and(eq(planoSecoes.planoId, criado.id), eq(planoSecoes.secao, "marketing")))
    const lido = await repo.obter(criado.id)
    expect(lido?.marketing).toEqual(planoPadrao("x").marketing)
    expect(lido).toEqual(criado)
  })

  describe("equivalência com o repositório em arquivo", () => {
    let dir: string

    beforeEach(async () => {
      dir = await mkdtemp(join(tmpdir(), "criarce-sql-"))
    })
    afterEach(() => rm(dir, { recursive: true, force: true }))

    const preencher = async (alvo: PlanRepository) => {
      const plano = await alvo.criar("Padaria")
      await alvo.salvarSecao(plano.id, "capa", { ...plano.capa, empresa: "Padaria Sol", cliente: "Maria" })
      await alvo.salvarSecao(plano.id, "sumario", { ...plano.sumario, setor: "Alimentação" })
      await alvo.salvarSecao(plano.id, "mercado", plano.mercado)
      await alvo.salvarSecao(plano.id, "fofa", { ...plano.fofa, forcas: ["Marca forte", "Ponto central"] })
      await alvo.salvarSecao(plano.id, "marketing", { ...plano.marketing, canais: [] })
      await alvo.salvarSecao(plano.id, "operacional", plano.operacional)
      await alvo.salvarSecao(plano.id, "financeiro", plano.financeiro)
      await alvo.salvarSecao(plano.id, "parecer", { texto: "Viável com ressalvas." })
      await alvo.salvarSecao(plano.id, "avaliacoes", { sumario: "Bom", "financeiro/investimentos": "Ótimo" })
      return alvo.obter(plano.id)
    }

    // id e datas são gerados por repositório; o resto do documento precisa ser idêntico.
    const comIdentidadeDe = (plano: BusinessPlan | null, fonte: BusinessPlan) =>
      plano && { ...plano, id: fonte.id, criadoEm: fonte.criadoEm, atualizadoEm: fonte.atualizadoEm }

    it("obter de um plano completo é igual ao mesmo plano no repositório em arquivo", async () => {
      const doSql = await preencher(repo)
      const doArquivo = await preencher(criarRepositorioArquivo(dir))
      if (!doSql) throw new Error("plano SQL não encontrado")
      expect(comIdentidadeDe(doArquivo, doSql)).toEqual(doSql)
      expect(doSql.atualizadoEm).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    })
  })
})

describe("planos por usuário", () => {
  let db: Db
  let ana: string
  let bia: string

  beforeEach(async () => {
    db = await criarDbTeste()
    const linhas = await db.insert(users).values([{ email: "ana@exemplo.com" }, { email: "bia@exemplo.com" }]).returning()
    ana = linhas.find((u) => u.email === "ana@exemplo.com")!.id
    bia = linhas.find((u) => u.email === "bia@exemplo.com")!.id
  })

  it("cada usuário só lista, abre e altera os próprios planos", async () => {
    const deAna = criarRepositorioSql(db, ana), deBia = criarRepositorioSql(db, bia)
    const plano = await deAna.criar("Da Ana")
    expect(await deBia.listar()).toEqual([])
    expect(await deBia.obter(plano.id)).toBeNull()
    await expect(deBia.salvarSecao(plano.id, "capa", plano.capa)).rejects.toThrow(/não encontrado/)
    expect((await deAna.listar()).map((p) => p.id)).toEqual([plano.id])
  })

  it("gravação recusada de outro usuário não muda seção, avaliações nem horário", async () => {
    const deAna = criarRepositorioSql(db, ana)
    const { id, capa } = await deAna.criar("Da Ana")
    const antes = await deAna.salvarSecao(id, "avaliacoes", { mercado: "Bom" })
    for (const intruso of [criarRepositorioSql(db, bia), criarRepositorioSql(db)]) {
      await expect(intruso.salvarSecao(id, "capa", { ...capa, empresa: "Invadida" })).rejects.toThrow(/não encontrado/)
      await expect(intruso.salvarSecao(id, "avaliacoes", {})).rejects.toThrow(/não encontrado/)
    }
    expect(await deAna.obter(id)).toEqual(antes)
  })

  it("plano sem dono não aparece para quem entrou", async () => {
    const antigo = await criarRepositorioSql(db).criar("Antigo")
    const deAna = criarRepositorioSql(db, ana)
    expect(await deAna.obter(antigo.id)).toBeNull()
    expect(await deAna.listar()).toEqual([])
    await expect(deAna.salvarSecao(antigo.id, "capa", antigo.capa)).rejects.toThrow(/não encontrado/)
  })

  it("sem usuário enxerga só os planos sem dono", async () => {
    const daAna = await criarRepositorioSql(db, ana).criar("Da Ana")
    const semDono = criarRepositorioSql(db)
    const antigo = await semDono.criar("Antigo")
    expect((await semDono.listar()).map((p) => p.id)).toEqual([antigo.id])
    expect(await semDono.obter(daAna.id)).toBeNull()
  })

  it("criar grava o dono do plano", async () => {
    const { id } = await criarRepositorioSql(db, ana).criar("Da Ana")
    expect(await db.select({ id: planos.id, usuarioId: planos.usuarioId }).from(planos)).toEqual([{ id, usuarioId: ana }])
  })
})
