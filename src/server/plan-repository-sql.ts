import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { businessPlanSchema, planoPadrao, secaoSchemas, type SecaoPlano } from "@/features/plano/schema"
import { idValido, resumoDoPlano, schemasSalvaveis, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"
import type { Acesso } from "@/server/auth/sessoes"
import type { Db } from "@/server/db/cliente"
import { planoAlteracoes, planoAvaliacoes, planos, planoSecoes } from "@/server/db/schema"
import { PlanoNaoEncontradoError, type PlanRepository } from "@/server/plan-repository"
import type { BusinessPlan } from "@/types/business-plan"

const SECOES = Object.keys(secaoSchemas) as SecaoPlano[]

// Linhas das três tabelas para um plano completo, com os horários do próprio plano.
export function linhasDoPlano(plano: BusinessPlan) {
  const criadoEm = new Date(plano.criadoEm)
  const atualizadoEm = new Date(plano.atualizadoEm)
  const planoId = plano.id
  return {
    plano: { id: planoId, nome: plano.nome, empresa: plano.capa.empresa, criadoEm, atualizadoEm },
    secoes: SECOES.map((secao) => ({ planoId, secao, dados: plano[secao], atualizadoEm })),
    avaliacoes: Object.entries(plano.avaliacoes).map(([bloco, nota]) => ({ planoId, bloco, nota, atualizadoEm })),
  }
}

// Sem usuário (login desativado) valem só os planos sem dono, nunca todos.
const doDono = (acesso: Acesso | null) => (acesso ? eq(planos.usuarioId, acesso.usuarioId) : isNull(planos.usuarioId))
const doPlano = (id: string, acesso: Acesso | null) => and(eq(planos.id, id), doDono(acesso))

// Roda na transação da própria gravação: alteração sem registro não fica no banco.
async function registrar(tx: Db, planoId: string, secao: SecaoSalvavel | "criacao", acesso: Acesso | null) {
  if (acesso) await tx.insert(planoAlteracoes).values({ planoId, secao, sessaoHash: acesso.sessaoHash })
}

// Lê plano, seções e avaliações e devolve o mesmo formato do repositório em arquivo.
// Seção sem linha (plano gravado antes dela existir) fica undefined e recebe o padrão do schema.
async function montar(db: Db, id: string, acesso: Acesso | null): Promise<BusinessPlan | null> {
  const [plano] = await db.select().from(planos).where(doPlano(id, acesso))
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
async function gravarSecao(db: Db, id: string, acesso: Acesso | null, secao: SecaoSalvavel, valor: unknown): Promise<BusinessPlan> {
  return db.transaction(async (tx) => {
    const [bloqueado] = await tx.select({ id: planos.id }).from(planos).where(doPlano(id, acesso)).for("update")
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

    await registrar(tx, id, secao, acesso)

    const plano = await montar(tx, id, acesso)
    if (!plano) throw new PlanoNaoEncontradoError(id)
    return plano
  })
}

export function criarRepositorioSql(db: Db, acesso: Acesso | null = null): PlanRepository {
  return {
    async listar() {
      const linhas = await db
        .select({ id: planos.id, nome: planos.nome, empresa: planos.empresa, atualizadoEm: planos.atualizadoEm })
        .from(planos)
        .where(doDono(acesso))
        .orderBy(desc(planos.atualizadoEm))
      return linhas.map(({ id, nome, empresa, atualizadoEm }) =>
        resumoDoPlano({ id, nome, atualizadoEm: atualizadoEm.toISOString(), capa: { empresa } }),
      )
    },

    obter: async (id) => (idValido(id) ? montar(db, id, acesso) : null),

    async criar(nome) {
      const plano = planoPadrao(nome)
      const linhas = linhasDoPlano(plano)
      await db.transaction(async (tx) => {
        await tx.insert(planos).values({ ...linhas.plano, usuarioId: acesso?.usuarioId })
        await tx.insert(planoSecoes).values(linhas.secoes)
        await registrar(tx, plano.id, "criacao", acesso)
      })
      return plano
    },

    async salvarSecao(id, secao, dados) {
      const valor = schemasSalvaveis[secao].parse(dados)
      if (!idValido(id)) throw new PlanoNaoEncontradoError(id)
      return gravarSecao(db, id, acesso, secao, valor)
    },
  }
}
