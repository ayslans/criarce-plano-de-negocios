// @vitest-environment node
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"
import { and, asc, eq, is, sql } from "drizzle-orm"
import { getTableConfig, PgTable } from "drizzle-orm/pg-core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import type { Db } from "@/server/db/cliente"
import { CHAVES_TESTE as chaves, criarDbComChave, linhas, linhasDoPlano } from "@/server/db/teste"
import type { Acesso } from "@/server/auth/sessoes"
import * as schema from "@/server/db/schema"
import { acoesAuditadas, aliasesEntidade, chavesIdempotencia, entidades, planoAvaliacoes, planos, planoSecoes, transacoes, versoesEntidade } from "@/server/db/schema"
import { criarRepositorioArquivo, IdempotenciaError, PlanoNaoEncontradoError, type PlanRepository } from "@/server/plan-repository"
import { criarRepositorioSql, gravarPlano } from "@/server/plan-repository-sql"
import { lerPlanoLegado } from "@/server/planos-legados"
import { accountHash, derivarChaves, naturalKeyHash } from "@/server/seguranca/chaves"
import { canonicalizar } from "@/server/seguranca/canonico"
import { abrirConta, ChaveMestraError, comConta, SEM_LOGIN } from "@/server/seguranca/conta"
import { abrirJson, selarJson } from "@/server/seguranca/envelope"
import type { BusinessPlan } from "@/types/business-plan"
import { contratoRepositorio } from "./contrato-repositorio"

contratoRepositorio("sql", async () => criarRepositorioSql(await criarDbComChave(), chaves))

describe("repositório de planos em SQL", () => {
  let db: Db
  let repo: PlanRepository

  beforeEach(async () => {
    db = await criarDbComChave()
    repo = criarRepositorioSql(db, chaves)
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

  it("nome, empresa e conteúdo não aparecem em texto claro em nenhuma tabela nova", async () => {
    const marca = "Marca-Sigilosa"
    const { id, capa, sumario } = await repo.criar(`${marca} nome`)
    await repo.salvarSecao(id, "capa", { ...capa, empresa: `${marca} empresa` })
    await repo.salvarSecao(id, "sumario", { ...sumario, setor: `${marca} setor` })
    await expect(repo.salvarSecao("nao-existe", "capa", { ...capa, empresa: marca })).rejects.toThrow()

    const novas = Object.values(schema).filter((t) => is(t, PgTable)).filter((t) => getTableConfig(t).schema)
    expect(novas).toHaveLength(10)
    const formas = [marca, Buffer.from(marca).toString("hex"), Buffer.from(marca).toString("base64").slice(0, 16)]
    for (const tabela of novas) {
      const conteudo = JSON.stringify(await linhas(db, sql`select to_jsonb(t) as linha from ${tabela} t`))
      for (const forma of formas) expect(conteudo).not.toContain(forma)
    }
    expect(await db.select({ payload: entidades.payloadJsonb }).from(entidades)).toEqual([{ payload: { versaoSchema: 1 } }])
  })

  // A compressão já esconde o texto: só abrir o envelope prova que ele está cifrado.
  it("sem a DEK da conta, nenhum envelope abre", async () => {
    await repo.criar("Padaria")
    const { accountHash: conta, dek } = await abrirConta(db, chaves, null)
    const [{ naturalKeyHash: natural, piiEnvelope }] = await db.select().from(entidades)
    const envelope = piiEnvelope ?? Buffer.alloc(0)
    const contexto = `${conta}|${natural}|1`
    expect(abrirJson(envelope, dek, contexto)).toMatchObject({ nome: "Padaria" })
    expect(() => abrirJson(envelope, Buffer.alloc(32, 9), contexto)).toThrow()
    // Com e sem os 28 bytes de iv e tag.
    for (const inicio of [0, 28]) expect(() => gunzipSync(envelope.subarray(inicio))).toThrow()
  })

  it("envelope da versão 1 não abre no lugar da versão 2, no registro nem no histórico", async () => {
    const chave = "chave-de-teste-0001"
    const { id, capa } = await repo.criar("Padaria")
    const salvar = () => repo.salvarSecao(id, "capa", { ...capa, empresa: "Nova" }, chave)
    await salvar()
    const [primeira] = await db.select().from(versoesEntidade).where(eq(versoesEntidade.version, 1))
    await db.update(entidades).set({ piiEnvelope: primeira.piiEnvelope })
    await expect(repo.obter(id)).rejects.toThrow()
    await expect(repo.listar()).rejects.toThrow()
    // O histórico não aceita UPDATE: a cópia entra como versão 3, e o replay passa a apontar para ela.
    await db.insert(versoesEntidade).values({ ...primeira, version: 3 })
    await db.update(chavesIdempotencia).set({ responseBody: { entityId: primeira.entityId, versao: 3 } }).where(eq(chavesIdempotencia.idempotencyKey, chave))
    await expect(salvar()).rejects.toThrow()
  })

  it("criar duas vezes com a mesma chave devolve o mesmo plano e lista só um", async () => {
    const chave = "chave-de-teste-0001"
    const [a, b] = await Promise.all([repo.criar("Padaria", chave), repo.criar("Padaria", chave)])
    expect(b).toEqual(a)
    expect(await repo.criar("Padaria", chave)).toEqual(a)
    expect((await repo.listar()).map((p) => p.id)).toEqual([a.id])
  })

  it("nomes iguais com chaves diferentes criam dois planos", async () => {
    await repo.criar("Padaria", "chave-de-teste-0001")
    await repo.criar("Padaria", "chave-de-teste-0002")
    expect((await repo.listar()).map((p) => p.nome)).toEqual(["Padaria", "Padaria"])
  })

  it("mesma chave com outro conteúdo lança IdempotenciaError 409 e não grava", async () => {
    await repo.criar("Padaria", "chave-de-teste-0001")
    const erro: unknown = await repo.criar("Oficina", "chave-de-teste-0001").catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(IdempotenciaError)
    expect(erro).toMatchObject({ status: 409, esperarS: undefined })
    expect(await repo.listar()).toHaveLength(1)
  })

  it("replay de uma gravação antiga devolve a resposta daquela versão e não altera o plano", async () => {
    const { id, capa } = await repo.criar("Padaria")
    const salvar = (empresa: string, chave: string) => repo.salvarSecao(id, "capa", { ...capa, empresa }, chave)
    const primeira = await salvar("Primeira", "chave-de-teste-0001")
    const segunda = await salvar("Segunda", "chave-de-teste-0002")
    expect(await salvar("Primeira", "chave-de-teste-0001")).toEqual(primeira)
    expect(await repo.obter(id)).toEqual(segunda)
  })

  it("replay de um plano não encontrado continua não encontrado", async () => {
    const salvar = () => repo.salvarSecao("nao-existe", "capa", {}, "chave-de-teste-0001")
    await expect(salvar()).rejects.toBeInstanceOf(PlanoNaoEncontradoError)
    await expect(salvar()).rejects.toBeInstanceOf(PlanoNaoEncontradoError)
  })

  it("alias leva o id antigo ao plano canônico em obter e salvarSecao", async () => {
    const canonico = await repo.criar("Canônico")
    const antigo = await repo.criar("Antigo")
    const entidadeDe = async (id: string) =>
      (await db.select().from(entidades).where(eq(entidades.naturalKeyHash, naturalKeyHash(chaves, "plano", id))))[0]
    const { entityId } = await entidadeDe(canonico.id)
    const substituida = await entidadeDe(antigo.id)
    await db.update(entidades).set({ status: "superseded", supersededByEntityId: entityId }).where(eq(entidades.entityId, substituida.entityId))
    await db.insert(aliasesEntidade).values({
      accountHash: substituida.accountHash, entityType: "plano", aliasNaturalKeyHash: substituida.naturalKeyHash,
      canonicalEntityId: entityId, reason: "teste",
    })

    expect(await repo.obter(antigo.id)).toEqual(canonico)
    const salvo = await repo.salvarSecao(antigo.id, "capa", { ...canonico.capa, empresa: "Nova" })
    expect(salvo).toMatchObject({ id: canonico.id, capa: { empresa: "Nova" } })
    expect(await repo.obter(canonico.id)).toEqual(salvo)
    expect((await repo.listar()).map((p) => p.id)).toEqual([canonico.id])
    expect((await entidadeDe(canonico.id)).currentVersion).toBe(2)
  })

  it("plano removido não é listado, obtido nem alterado", async () => {
    const { id, capa } = await repo.criar("Removido")
    await db.update(entidades).set({ status: "tombstoned", tombstoneReason: "teste" })
    expect(await repo.listar()).toEqual([])
    expect(await repo.obter(id)).toBeNull()
    await expect(repo.salvarSecao(id, "capa", capa)).rejects.toThrow(/não encontrado/)
  })

  it("chave mestra diferente da do banco lança ChaveMestraError em listar, sem lista vazia", async () => {
    await repo.criar("Padaria")
    const comOutra = criarRepositorioSql(db, derivarChaves(Buffer.alloc(32, 2)))
    await expect(comOutra.listar()).rejects.toBeInstanceOf(ChaveMestraError)
    await expect(comOutra.criar("Outro")).rejects.toBeInstanceOf(ChaveMestraError)
  })

  it("plano gravado antes de existir a seção marketing recebe os padrões do schema", async () => {
    const criado = await repo.criar("Antigo")
    const conta = await abrirConta(db, chaves, null)
    const [{ naturalKeyHash: natural }] = await db.select().from(entidades)
    const semMarketing = { ...criado, marketing: undefined }
    await db.update(entidades).set({ piiEnvelope: selarJson(semMarketing, conta.dek, `${conta.accountHash}|${natural}|1`) })
    expect(await repo.obter(criado.id)).toEqual(criado)
  })

  it("lerPlanoLegado monta o plano das tabelas antigas e completa seções ausentes", async () => {
    const plano: BusinessPlan = { ...planoPadrao("Legado"), avaliacoes: { mercado: "Bom" } }
    const antigas = linhasDoPlano(plano)
    await db.insert(planos).values(antigas.plano)
    await db.insert(planoSecoes).values(antigas.secoes)
    await db.insert(planoAvaliacoes).values(antigas.avaliacoes)
    expect(await lerPlanoLegado(db, plano.id)).toEqual(plano)
    await db.delete(planoSecoes).where(and(eq(planoSecoes.planoId, plano.id), eq(planoSecoes.secao, "marketing")))
    expect(await lerPlanoLegado(db, plano.id)).toEqual(plano)
    expect(await lerPlanoLegado(db, "inexistente")).toBeNull()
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
  const usuarioAna = "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"
  const ana: Acesso = { usuarioId: usuarioAna, sessaoHash: "hash-ana-1" }
  const ana2: Acesso = { usuarioId: usuarioAna, sessaoHash: "hash-ana-2" }
  const bia: Acesso = { usuarioId: "4a1d3c0e-93b5-4d0f-8a53-6f1b8c1f2b22", sessaoHash: "hash-bia" }

  const historico = () =>
    db
      .select({ operacao: transacoes.operation, ator: transacoes.actorId, tipo: transacoes.actorType, status: transacoes.status, delta: transacoes.payloadDelta })
      .from(transacoes)
      .orderBy(asc(transacoes.createdAt))

  beforeEach(async () => {
    db = await criarDbComChave()
  })

  it("cada usuário só lista, abre e altera os próprios planos", async () => {
    const deAna = criarRepositorioSql(db, chaves, ana), deBia = criarRepositorioSql(db, chaves, bia)
    const plano = await deAna.criar("Da Ana")
    expect(await deBia.listar()).toEqual([])
    expect(await deBia.obter(plano.id)).toBeNull()
    await expect(deBia.salvarSecao(plano.id, "capa", plano.capa)).rejects.toThrow(/não encontrado/)
    expect((await deAna.listar()).map((p) => p.id)).toEqual([plano.id])
  })

  it("gravação recusada de outro usuário não muda seção, avaliações nem horário", async () => {
    const deAna = criarRepositorioSql(db, chaves, ana)
    const { id, capa } = await deAna.criar("Da Ana")
    const antes = await deAna.salvarSecao(id, "avaliacoes", { mercado: "Bom" })
    for (const intruso of [criarRepositorioSql(db, chaves, bia), criarRepositorioSql(db, chaves)]) {
      await expect(intruso.salvarSecao(id, "capa", { ...capa, empresa: "Invadida" })).rejects.toThrow(/não encontrado/)
      await expect(intruso.salvarSecao(id, "avaliacoes", {})).rejects.toThrow(/não encontrado/)
    }
    expect(await deAna.obter(id)).toEqual(antes)
  })

  it("plano sem dono não aparece para quem entrou", async () => {
    const antigo = await criarRepositorioSql(db, chaves).criar("Antigo")
    const deAna = criarRepositorioSql(db, chaves, ana)
    expect(await deAna.obter(antigo.id)).toBeNull()
    expect(await deAna.listar()).toEqual([])
    await expect(deAna.salvarSecao(antigo.id, "capa", antigo.capa)).rejects.toThrow(/não encontrado/)
  })

  it("sem usuário enxerga só os planos sem dono", async () => {
    const daAna = await criarRepositorioSql(db, chaves, ana).criar("Da Ana")
    const semDono = criarRepositorioSql(db, chaves)
    const antigo = await semDono.criar("Antigo")
    expect((await semDono.listar()).map((p) => p.id)).toEqual([antigo.id])
    expect(await semDono.obter(daAna.id)).toBeNull()
  })

  it("criar grava o plano na conta de quem criou", async () => {
    await criarRepositorioSql(db, chaves, ana).criar("Da Ana")
    expect(await db.select({ conta: entidades.accountHash }).from(entidades)).toEqual([{ conta: accountHash(chaves, usuarioAna) }])
  })

  it("cada gravação cria uma versão e uma transação com o hash da sessão que a fez", async () => {
    const { id, capa } = await criarRepositorioSql(db, chaves, ana).criar("Da Ana")
    const depois = criarRepositorioSql(db, chaves, ana2)
    expect((await depois.listar()).map((p) => p.id)).toEqual([id])
    await depois.salvarSecao(id, "capa", { ...capa, empresa: "Nova" })
    await criarRepositorioSql(db, chaves, ana).salvarSecao(id, "avaliacoes", { mercado: "Bom" })
    const comum = { tipo: "user", status: "committed" }
    expect(await historico()).toEqual([
      { ...comum, operacao: "plano.criar", ator: ana.sessaoHash, delta: {} },
      { ...comum, operacao: "plano.salvar_secao", ator: ana2.sessaoHash, delta: { secao: "capa" } },
      { ...comum, operacao: "plano.salvar_secao", ator: ana.sessaoHash, delta: { secao: "avaliacoes" } },
    ])
    const versoes = await db.select().from(versoesEntidade).orderBy(asc(versoesEntidade.version))
    expect(versoes.map((v) => [v.version, v.createdByActor])).toEqual([[1, ana.sessaoHash], [2, ana2.sessaoHash], [3, ana.sessaoHash]])
    const estados = await db.select().from(transacoes).orderBy(asc(transacoes.createdAt))
    expect(estados.map((t) => t.afterStateHash)).toEqual(versoes.map((v) => v.canonicalFingerprint))
    expect(estados.map((t) => t.beforeStateHash)).toEqual([null, ...versoes.slice(0, 2).map((v) => v.canonicalFingerprint)])
  })

  it("plano de outra conta: não encontrado, transação rejected na conta de quem tentou", async () => {
    const { id, capa } = await criarRepositorioSql(db, chaves, ana).criar("Da Ana")
    await expect(criarRepositorioSql(db, chaves, bia).salvarSecao(id, "capa", capa)).rejects.toBeInstanceOf(PlanoNaoEncontradoError)
    const gravadas = await db.select().from(transacoes).orderBy(asc(transacoes.createdAt))
    expect(gravadas).toHaveLength(2)
    expect(gravadas[1]).toMatchObject({ accountHash: accountHash(chaves, bia.usuarioId), status: "rejected", actorId: bia.sessaoHash, entityId: null })
    expect(await db.select().from(versoesEntidade)).toHaveLength(1)
  })

  it("o mesmo conteúdo em duas contas tem hashes diferentes, e nenhum é o SHA-256 puro", async () => {
    const plano = planoPadrao("Padaria")
    for (const acesso of [ana, bia]) {
      await criarRepositorioSql(db, chaves, acesso).criar("Padaria")
      const conta = await abrirConta(db, chaves, acesso)
      await db.update(entidades).set({ status: "tombstoned" }).where(eq(entidades.accountHash, conta.accountHash))
      await comConta(db, conta, (tx) => gravarPlano(tx, conta, chaves, plano, 201))
    }
    const sha256 = (entrada: string) => createHash("sha256").update(entrada).digest("hex")
    const pedidos = (await db.select().from(transacoes)).map((t) => t.requestHash)
    const impressoes = (await db.select().from(entidades).where(eq(entidades.status, "active"))).map((e) => e.canonicalFingerprint)
    expect(new Set(pedidos).size).toBe(2)
    expect(pedidos).not.toContain(sha256(`v1|plano.criar|${canonicalizar({ nome: "Padaria" })}`))
    const conteudo = canonicalizar({ ...plano, criadoEm: undefined, atualizadoEm: undefined })
    for (const prefixo of ["v1|plano|", "v1|entidade|plano|"]) expect(impressoes).not.toContain(sha256(prefixo + conteudo))
    expect(impressoes).toHaveLength(2)
    expect(new Set(impressoes).size).toBe(2)
  })

  it("seção inválida não abre transação no ledger", async () => {
    const deAna = criarRepositorioSql(db, chaves, ana)
    const { id } = await deAna.criar("Da Ana")
    await expect(deAna.salvarSecao(id, "capa", { empresa: 42 })).rejects.toThrow()
    expect(await historico()).toHaveLength(1)
  })

  it("recusar deixa auditoria denied na conta de quem pediu", async () => {
    await criarRepositorioSql(db, chaves, ana).recusar("plano.criar", "corpo_invalido", "chave-de-teste-0001")
    expect(await db.select().from(acoesAuditadas)).toMatchObject([
      { accountHash: accountHash(chaves, usuarioAna), actionName: "plano.criar", outcome: "denied", idempotencyKey: "chave-de-teste-0001", metadata: { motivo: "corpo_invalido" } },
    ])
  })

  it("se o registro falhar, a alteração é desfeita", async () => {
    const deAna = criarRepositorioSql(db, chaves, ana)
    const { id, capa } = await deAna.criar("Da Ana")
    // O Postgres recusa o byte nulo no ator da versão e da transação.
    const semRegistro = criarRepositorioSql(db, chaves, { ...ana, sessaoHash: "\u0000" })
    await expect(semRegistro.salvarSecao(id, "capa", { ...capa, empresa: "Nova" })).rejects.toThrow()
    await expect(semRegistro.criar("Outro")).rejects.toThrow()
    expect((await deAna.obter(id))?.capa.empresa).toBe("")
    expect(await deAna.listar()).toHaveLength(1)
  })

  it("com o login desativado, o ator é system e sem-login", async () => {
    const semLogin = criarRepositorioSql(db, chaves)
    const { id, capa } = await semLogin.criar("Local")
    expect((await semLogin.salvarSecao(id, "capa", { ...capa, empresa: "Nova" })).capa.empresa).toBe("Nova")
    expect((await historico()).map((t) => [t.tipo, t.ator])).toEqual([["system", SEM_LOGIN], ["system", SEM_LOGIN]])
  })
})
