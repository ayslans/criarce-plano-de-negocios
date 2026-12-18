import { desc, eq, sql } from "drizzle-orm"
import { businessPlanSchema, planoPadrao, secaoSchemas, type SecaoPlano } from "@/features/plano/schema"
import { idValido, resumoDoPlano, schemasSalvaveis, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import type { Db } from "@/server/db/cliente"
import { planoAvaliacoes, planos, planoSecoes } from "@/server/db/schema"
import { PlanoNaoEncontradoError, type PlanRepository } from "@/server/plan-repository"
import type { BusinessPlan } from "@/types/business-plan"

export const SECOES =Object.keys(secaoSchemas) as SecaoPlano[]

// Lê plano, seções e avaliações e devolve o mesmo formato do repositório em arquivo.
// Seção sem linha (plano gravado antes dela existir) fica undefined e recebe o padrão do schema.
async function montar(db: Db, id: string): Promise<BusinessPlan | null> {
  const [plano] = await db.select().from(planos).where(eq(planos.id, id))
  if (!plano) return null
  const [secoes, avaliacoes] = await Promise.all([
    db.select().from(planoSecoes).where(eq(planoSecoes.planoId, id)),
    db.select().from(planoAvaliacoes).where(eq(planoAvaliacoes.planoId, id)),
  ])
  return businessPlanSchema.parse({
    id: plano.id,
    nome: plano.nome,
    criadoEm: plano.criadoEm.toISOString(),
    atualizadoEm: plano.atualizadoEm.toISOString(),
    ...Object.fromEntries(secoes.map(({ secao, dados }) => [secao, dados])),
    avaliacoes: Object.fromEntries(avaliacoes.map(({ bloco, nota }) => [bloco, nota])),
  })
}

// Grava uma seção (ou as avaliações) com a linha do plano bloqueada: gravações do mesmo plano
// se enfileiram no banco e atualizado_em nunca volta no tempo.
async function gravarSecao(db: Db, id: string, secao: SecaoSalvavel, valor: unknown): Promise<BusinessPlan> {
  return db.transaction(async (tx) => {
    const [bloqueado] = await tx.select({ id: planos.id }).from(planos).where(eq(planos.id, id)).for("update")
    if (!bloqueado) throw new PlanoNaoEncontradoError(id)
    const agora = new Date()

    if (secao === "avaliacoes") {
      const entradas = Object.entries(valor as BusinessPlan["avaliacoes"])
      await tx.delete(planoAvaliacoes).where(eq(planoAvaliacoes.planoId, id))
      if (entradas.length > 0) {
        await tx
          .insert(planoAvaliacoes)
          .values(entradas.map(([bloco, nota]) => ({ planoId: id, bloco, nota, atualizadoEm: agora })))
      }
    } else {
      await tx
        .insert(planoSecoes)
        .values({ planoId: id, secao, dados: valor, atualizadoEm: agora })
        .onConflictDoUpdate({ target: [planoSecoes.planoId, planoSecoes.secao], set: { dados: valor, atualizadoEm: agora } })
    }

    const empresa = secao === "capa" ? { empresa: (valor as BusinessPlan["capa"]).empresa } : {}
    await tx
      .update(planos)
      .set({ atualizadoEm: sql`greatest(${planos.atualizadoEm}, ${agora.toISOString()}::timestamptz)`, ...empresa })
      .where(eq(planos.id, id))

    const plano = await montar(tx, id)
    if (!plano) throw new PlanoNaoEncontradoError(id)
    return plano
  })
}

export function criarRepositorioSql(db: Db): PlanRepository {
  return {
    async listar() {
      const linhas = await db
        .select({ id: planos.id, nome: planos.nome, empresa: planos.empresa, atualizadoEm: planos.atualizadoEm })
        .from(planos)
        .orderBy(desc(planos.atualizadoEm))
      return linhas.map(({ id, nome, empresa, atualizadoEm }) =>
        resumoDoPlano({ id, nome, atualizadoEm: atualizadoEm.toISOString(), capa: { empresa } }),
      )
    },

    obter: async (id) => (idValido(id) ? montar(db, id) : null),

    async criar(nome) {
      const plano = planoPadrao(nome)
      await db.transaction(async (tx) => {
        await tx.insert(planos).values({
          id: plano.id,
          nome: plano.nome,
          empresa: plano.capa.empresa,
          criadoEm: new Date(plano.criadoEm),
          atualizadoEm: new Date(plano.atualizadoEm),
        })
        await tx.insert(planoSecoes).values(
          SECOES.map((secao) => ({ planoId: plano.id, secao, dados: plano[secao], atualizadoEm: new Date(plano.atualizadoEm) })),
        )
      })
      return plano
    },

    async salvarSecao(id, secao, dados) {
      const valor = schemasSalvaveis[secao].parse(dados)
      if (!idValido(id)) throw new PlanoNaoEncontradoError(id)
      return gravarSecao(db, id, secao, valor)
    },
  }
}
