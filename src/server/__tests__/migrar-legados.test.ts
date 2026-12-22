// @vitest-environment node
import { eq, sql } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import type { Db } from "@/server/db/cliente"
import { contas, entidades, planoAlteracoes, planoAvaliacoes, planos, planoSecoes, sessoes, transacoes, users, versoesEntidade } from "@/server/db/schema"
import { CHAVES_TESTE as chaves, criarDbComChave } from "@/server/db/teste"
import { descrever, migrarLegados, migrarPlanos, vincularPlano } from "@/server/migrar-planos"
import type { PlanRepository } from "@/server/plan-repository"
import { criarRepositorioSql, gravarPlano } from "@/server/plan-repository-sql"
import { linhasDoPlano } from "@/server/planos-legados"
import { accountHash, derivarChaves } from "@/server/seguranca/chaves"
import { abrirConta, ChaveMestraError, comConta, SEM_LOGIN } from "@/server/seguranca/conta"
import type { BusinessPlan } from "@/types/business-plan"

const ANA = "0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11"
const BIA = "1c9f6a52-6a0e-4c43-9a2c-0d9f1f0b7a22"
const EMAIL = "ana@exemplo.com"
const SESSAO = "5".repeat(64)
const NADA = { inseridos: 0, atualizados: 0, ignorados: 0, falhas: [] }

const plano = (id: string, empresa: string, atualizadoEm = "2026-05-02T10:00:00.123Z"): BusinessPlan => {
  const base = planoPadrao(`Plano ${id}`)
  return { ...base, id, criadoEm: "2026-05-01T09:00:00.456Z", atualizadoEm, capa: { ...base.capa, empresa }, avaliacoes: { mercado: "Bom" } }
}

describe("planos que já existem no banco", () => {
  let db: Db
  let semLogin: PlanRepository
  let deAna: PlanRepository

  const repositorio = (usuarioId: string) => criarRepositorioSql(db, chaves, { usuarioId, sessaoHash: SESSAO })
  const origemCom = (...lista: BusinessPlan[]) =>
    ({ obter: async (id: string) => lista.find((p) => p.id === id) ?? null }) as unknown as PlanRepository

  async function inserirLegado(dado: BusinessPlan, usuarioId: string | null = null) {
    const antigas = linhasDoPlano(dado)
    await db.insert(planos).values({ ...antigas.plano, usuarioId })
    await db.insert(planoSecoes).values(antigas.secoes)
    await db.insert(planoAvaliacoes).values(antigas.avaliacoes)
  }

  const legadas = () => Promise.all([planos, planoSecoes, planoAvaliacoes, planoAlteracoes].map((t) => db.select().from(t)))
  const entidadesDe = (sujeito: string) => db.select().from(entidades).where(eq(entidades.accountHash, accountHash(chaves, sujeito)))

  beforeEach(async () => {
    db = await criarDbComChave()
    await db.insert(users).values([{ id: ANA, email: EMAIL }, { id: BIA, email: "bia@exemplo.com" }])
    semLogin = criarRepositorioSql(db, chaves)
    deAna = repositorio(ANA)
  })

  describe("migrarLegados", () => {
    const [daAna, daBia, semDono] = [plano("plano-ana", "Ana ME"), plano("plano_bia", "Bia ME"), plano("Antigo-1", "Sem dono")]

    beforeEach(async () => {
      await inserirLegado(daAna, ANA)
      await inserirLegado(daBia, BIA)
      await inserirLegado(semDono)
    })

    it("cada plano aparece igual, só para o dono certo", async () => {
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, inseridos: 3 })
      for (const [repo, dado] of [[deAna, daAna], [repositorio(BIA), daBia], [semLogin, semDono]] as const) {
        expect(await repo.obter(dado.id)).toEqual(dado)
        expect((await repo.listar()).map((p) => p.id)).toEqual([dado.id])
      }
    })

    it("repetir só ignora, e as gravações são do ator system", async () => {
      await migrarLegados(db, chaves)
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, ignorados: 3 })
      const gravadas = await db.select().from(transacoes)
      expect(gravadas).toHaveLength(3)
      for (const t of gravadas) {
        expect(t).toMatchObject({ operation: "plano.migrar", actorType: "system", actorId: "migracao", status: "committed" })
        expect(t.idempotencyKey).toBe(`migracao:${t.requestHash}`)
      }
    })

    it("plano editado depois da migração não volta atrás", async () => {
      await migrarLegados(db, chaves)
      const editado = await deAna.salvarSecao(daAna.id, "capa", { ...daAna.capa, empresa: "Editada" })
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, ignorados: 3 })
      expect(await deAna.obter(daAna.id)).toEqual(editado)
    })

    it("plano corrompido vira falha com o id e os demais migram", async () => {
      await db.update(planoSecoes).set({ dados: "conteúdo sigiloso" }).where(sql`plano_id = ${daBia.id} and secao = 'capa'`)
      const r = await migrarLegados(db, chaves)
      expect(r).toEqual({ ...NADA, inseridos: 2, falhas: [{ id: daBia.id, erro: "ZodError: capa" }] })
      expect(await deAna.obter(daAna.id)).toEqual(daAna)
      expect(await semLogin.obter(semDono.id)).toEqual(semDono)
    })

    it("conta suspensa vira falha só para os planos dela", async () => {
      await deAna.listar()
      await db.update(contas).set({ status: "suspended" })
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, inseridos: 2, falhas: [{ id: daAna.id, erro: "A conta não está ativa" }] })
    })

    it("falha geral do banco interrompe, em vez de contar como defeito de cada plano", async () => {
      await db.execute(sql`create function public.sem_disco() returns trigger language plpgsql as $$ begin raise exception 'x' using errcode = 'disk_full'; end $$`)
      await db.execute(sql`create trigger sem_disco before insert on entities.entity_registry for each row execute function public.sem_disco()`)
      try {
        await expect(migrarLegados(db, chaves)).rejects.toMatchObject({ cause: { code: "53100" } })
      } finally {
        await db.execute(sql`drop function public.sem_disco() cascade`)
      }
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, inseridos: 3 })
    })

    it("conta criada com outra chave mestra interrompe", async () => {
      await db.insert(contas).values({ accountHash: "0".repeat(64), externalSubjectRef: ANA })
      await expect(migrarLegados(db, chaves)).rejects.toThrow(ChaveMestraError)
    })

    it("as tabelas antigas não mudam", async () => {
      await db.insert(sessoes).values({ tokenHash: SESSAO, userId: ANA, expiraEm: new Date() })
      await db.insert(planoAlteracoes).values({ planoId: daAna.id, secao: "capa", sessaoHash: SESSAO })
      const antes = await legadas()
      await migrarLegados(db, chaves)
      await vincularPlano(db, chaves, EMAIL, semDono.id)
      await migrarLegados(db, chaves)
      expect(await legadas()).toEqual(antes)
    })

    it("com a chave de outro banco, para antes de gravar", async () => {
      await expect(migrarLegados(db, derivarChaves(Buffer.alloc(32, 9)))).rejects.toThrow(ChaveMestraError)
      expect(await db.select().from(entidades)).toEqual([])
    })
  })

  describe("vincularPlano", () => {
    const dado = plano("p1", "Sem dono")
    const importar = (...lista: BusinessPlan[]) => migrarPlanos(origemCom(...lista), db, lista.map((p) => p.id), chaves)

    it("o plano passa para a pessoa com o mesmo id e fica tombstoned em sem-login", async () => {
      await importar(dado)
      expect(await vincularPlano(db, chaves, ` ${EMAIL.toUpperCase()} `, "p1")).toBe("vinculado")
      expect(await deAna.obter("p1")).toEqual(dado)
      expect(await semLogin.obter("p1")).toBeNull()
      expect(await semLogin.listar()).toEqual([])
      expect(await entidadesDe(SEM_LOGIN)).toMatchObject([{ status: "tombstoned", tombstoneReason: "vinculado", currentVersion: 2 }])
      const versoes = await db.select().from(versoesEntidade).where(eq(versoesEntidade.accountHash, accountHash(chaves, SEM_LOGIN)))
      expect(versoes.map((v) => [v.version, v.statusAtVersion]).sort()).toEqual([[1, "active"], [2, "tombstoned"]])
      const vinculos = (await db.select().from(transacoes)).filter((t) => t.operation !== "plano.importar")
      expect(vinculos.map((t) => [t.operation, t.accountHash, t.actorType, t.status]).sort()).toEqual([
        ["plano.remover", accountHash(chaves, SEM_LOGIN), "system", "committed"],
        ["plano.vincular", accountHash(chaves, ANA), "system", "committed"],
      ])
      expect(await vincularPlano(db, chaves, EMAIL, "p1")).toBe("plano_inexistente")
    })

    it("perder a conexão interrompe a cópia, em vez de contar como defeito do plano", async () => {
      const semBanco = { obter: () => Promise.reject(Object.assign(new Error("x"), { code: "ECONNRESET" })) } as unknown as PlanRepository
      await expect(migrarPlanos(semBanco, db, ["p1"], chaves)).rejects.toMatchObject({ code: "ECONNRESET" })
    })

    it("e-mail ou plano desconhecido não muda nada", async () => {
      await importar(dado)
      expect(await vincularPlano(db, chaves, "ninguem@exemplo.com", "p1")).toBe("usuario_inexistente")
      expect(await vincularPlano(db, chaves, EMAIL, "outro")).toBe("plano_inexistente")
      expect(await semLogin.obter("p1")).toEqual(dado)
      expect(await deAna.listar()).toEqual([])
    })

    it("importar ou migrar de novo não recria em sem-login o plano já vinculado", async () => {
      await inserirLegado(dado)
      await migrarLegados(db, chaves)
      await vincularPlano(db, chaves, EMAIL, "p1")
      const maisNovo = { ...dado, atualizadoEm: "2026-06-01T00:00:00.000Z" }
      expect(await importar(dado)).toEqual({ ...NADA, ignorados: 1 })
      expect(await importar(maisNovo)).toEqual({ ...NADA, ignorados: 1 })
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, ignorados: 1 })
      await db.update(planos).set({ atualizadoEm: new Date(maisNovo.atualizadoEm) })
      expect(await migrarLegados(db, chaves)).toEqual({ ...NADA, ignorados: 1 })
      expect(await semLogin.listar()).toEqual([])
      expect(await deAna.obter("p1")).toEqual(dado)
    })

    it("não sobrescreve a versão mais nova que a pessoa já tem", async () => {
      const maisNovo = { ...plano("p1", "Da Ana"), atualizadoEm: "2026-06-01T00:00:00.000Z" }
      await migrarPlanos(origemCom(maisNovo), db, ["p1"], chaves, { usuarioId: ANA })
      await importar(dado)
      expect(await vincularPlano(db, chaves, EMAIL, "p1")).toBe("vinculado")
      expect(await deAna.obter("p1")).toEqual(maisNovo)
      expect(await semLogin.obter("p1")).toBeNull()
    })

    const FUTURO = "2099-01-01T00:00:00.000Z"

    // Só a remoção na origem falha, como numa queda logo depois da cópia.
    async function cairAntesDeRemover() {
      await db.execute(sql`create function public.queda() returns trigger language plpgsql as $$ begin raise exception 'queda'; end $$`)
      await db.execute(sql`create trigger queda before update on entities.entity_registry for each row when (new.status = 'tombstoned') execute function public.queda()`)
      try {
        await expect(vincularPlano(db, chaves, EMAIL, "p1")).rejects.toThrow()
      } finally {
        await db.execute(sql`drop function public.queda() cascade`)
      }
    }

    // Executa `edicao` assim que a cópia aparece no destino, antes da remoção.
    const editandoNoMeio = (edicao: () => Promise<unknown>) => {
      let editado = false
      return new Proxy(db, {
        get(alvo, nome) {
          if (nome !== "transaction") return Reflect.get(alvo, nome, alvo)
          return async (...args: Parameters<Db["transaction"]>) => {
            const r = await alvo.transaction(...args)
            if (!editado && (await entidadesDe(ANA)).length) {
              editado = true
              await edicao()
            }
            return r
          }
        },
      })
    }

    it("queda entre a cópia e a remoção: o plano fica nas duas contas e repetir conclui", async () => {
      await importar(dado)
      await cairAntesDeRemover()
      expect(await semLogin.obter("p1")).toEqual(dado)
      const editado = await deAna.salvarSecao("p1", "capa", { ...dado.capa, empresa: "Editada por Ana" })
      expect(await vincularPlano(db, chaves, EMAIL, "p1")).toBe("vinculado")
      expect(await deAna.obter("p1")).toEqual(editado)
      expect(await semLogin.obter("p1")).toBeNull()
    })

    it.each([["no passado", dado.atualizadoEm], ["adiante do relógio", FUTURO]])("edição entre a cópia e a remoção chega à pessoa, com data %s", async (_, atualizadoEm) => {
      await importar({ ...dado, atualizadoEm })
      const comEdicao = editandoNoMeio(() => semLogin.salvarSecao("p1", "capa", { ...dado.capa, empresa: "Durante" }))
      expect(await vincularPlano(comEdicao, chaves, EMAIL, "p1")).toBe("vinculado")
      expect((await deAna.obter("p1"))?.capa.empresa).toBe("Durante")
      expect(await semLogin.obter("p1")).toBeNull()
    })

    it("edição em sem-login depois da queda e antes de repetir chega à pessoa", async () => {
      await importar({ ...dado, atualizadoEm: FUTURO })
      await cairAntesDeRemover()
      const editado = await semLogin.salvarSecao("p1", "capa", { ...dado.capa, empresa: "Depois da queda" })
      expect(await vincularPlano(db, chaves, EMAIL, "p1")).toBe("vinculado")
      expect(await deAna.obter("p1")).toEqual(editado)
      expect(await semLogin.obter("p1")).toBeNull()
    })

    it("plano adiante do relógio nas duas contas: a edição de sem-login chega à pessoa", async () => {
      const futuro = { ...dado, atualizadoEm: FUTURO }
      await importar(futuro)
      await migrarPlanos(origemCom(futuro), db, ["p1"], chaves, { usuarioId: ANA })
      const editado = await semLogin.salvarSecao("p1", "capa", { ...dado.capa, empresa: "Editada" })
      expect(await vincularPlano(db, chaves, EMAIL, "p1")).toBe("vinculado")
      expect(await deAna.obter("p1")).toEqual(editado)
    })

    describe("mesma data com conteúdo diferente", () => {
      const outro = { ...dado, nome: "Conteúdo sigiloso" }
      const recusa = /mesma data.*conteúdo diferente/
      const gravarNaOrigem = async () => {
        const conta = await abrirConta(db, chaves, null)
        await comConta(db, conta, (tx) => gravarPlano(tx, conta, chaves, outro, 200))
      }

      it("recusa sem remover nem sobrescrever, e volta a funcionar depois que a pessoa edita", async () => {
        await importar(dado)
        await migrarPlanos(origemCom(outro), db, ["p1"], chaves, { usuarioId: ANA })
        const erro: unknown = await vincularPlano(db, chaves, EMAIL, "p1").catch((e: unknown) => e)
        expect(descrever(erro)).toMatch(recusa)
        expect(descrever(erro)).not.toMatch(/sigiloso|exemplo\.com/)
        expect(await semLogin.obter("p1")).toEqual(dado)
        expect(await deAna.obter("p1")).toEqual(outro)

        const editado = await deAna.salvarSecao("p1", "capa", { ...dado.capa, empresa: "Escolha de Ana" })
        expect(await vincularPlano(db, chaves, EMAIL, "p1")).toBe("vinculado")
        expect(await deAna.obter("p1")).toEqual(editado)
      })

      it("a versão, e não a data, revela a mudança da origem entre a cópia e a remoção", async () => {
        await importar(dado)
        await expect(vincularPlano(editandoNoMeio(gravarNaOrigem), chaves, EMAIL, "p1")).rejects.toThrow(recusa)
        expect(await semLogin.obter("p1")).toEqual(outro)
      })

      it("a mudança da origem depois de uma queda não repete o resultado antigo", async () => {
        await importar(dado)
        await cairAntesDeRemover()
        await gravarNaOrigem()
        await expect(vincularPlano(db, chaves, EMAIL, "p1")).rejects.toThrow(recusa)
        expect(await semLogin.obter("p1")).toEqual(outro)
      })
    })
  })
})
