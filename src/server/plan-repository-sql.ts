import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { idValido, resumoDoPlano, schemasSalvaveis } from "@/features/plano/secoes-salvaveis"
import type { Acesso } from "@/server/auth/sessoes"
import type { Db } from "@/server/db/cliente"
import { aliasesEntidade, entidades, versoesEntidade } from "@/server/db/schema"
import { auditarRecusa, executar, type Efeito, type Pedido, type Recusa, type Resultado } from "@/server/idempotencia/executor"
import { IdempotenciaError, PlanoNaoEncontradoError, type PlanRepository } from "@/server/plan-repository"
import { hashEntidade } from "@/server/seguranca/canonico"
import { naturalKeyHash, type Chaves } from "@/server/seguranca/chaves"
import { abrirConta, comConta, conferirChaveMestra, type Conta } from "@/server/seguranca/conta"
import { abrirJson, selarJson } from "@/server/seguranca/envelope"
import type { BusinessPlan } from "@/types/business-plan"

const TIPO = "plano"
const VERSAO_SCHEMA = 1
const NAO_ENCONTRADO: Recusa = { recusa: "plano_nao_encontrado", status: 404 }

type Selado = { naturalKeyHash: string; versao: number; piiEnvelope: Buffer | null }

// A versão entra para que um envelope antigo não abra no lugar de um novo.
const contexto = (conta: Conta, natural: string, versao: number) => `${conta.accountHash}|${natural}|${versao}`
const abrirEnvelope = (conta: Conta, { naturalKeyHash: natural, versao, piiEnvelope }: Selado) =>
  abrirJson(piiEnvelope ?? Buffer.alloc(0), conta.dek, contexto(conta, natural, versao))

// O id entra e as datas não: planos distintos nunca colidem, e regravar o mesmo conteúdo dá a mesma impressão.
const impressaoDoPlano = (conta: Conta, plano: BusinessPlan) =>
  hashEntidade(conta.dek, TIPO, { ...plano, criadoEm: undefined, atualizadoEm: undefined })

// O alias vem antes: o id de um plano substituído leva ao canônico.
async function localizar(tx: Db, conta: Conta, chaves: Chaves, id: string, travar: boolean, status = "active") {
  const { accountHash } = conta
  const natural = naturalKeyHash(chaves, TIPO, id)
  const [alias] = await tx
    .select({ entityId: aliasesEntidade.canonicalEntityId })
    .from(aliasesEntidade)
    .where(
      and(
        eq(aliasesEntidade.accountHash, accountHash),
        eq(aliasesEntidade.entityType, TIPO),
        eq(aliasesEntidade.aliasNaturalKeyHash, natural),
      ),
    )
  const consulta = tx
    .select()
    .from(entidades)
    .where(
      and(
        eq(entidades.accountHash, accountHash),
        eq(entidades.entityType, TIPO),
        eq(entidades.status, status),
        alias ? eq(entidades.entityId, alias.entityId) : eq(entidades.naturalKeyHash, natural),
      ),
    )
  const [entidade] = await (travar ? consulta.for("update") : consulta)
  return entidade
}

export async function lerPlano(
  tx: Db,
  conta: Conta,
  chaves: Chaves,
  id: string,
  travar = false,
): Promise<{ entityId: string; plano: BusinessPlan } | null> {
  const entidade = await localizar(tx, conta, chaves, id, travar)
  if (!entidade) return null
  const { entityId, currentVersion: versao } = entidade
  return { entityId, plano: businessPlanSchema.parse(abrirEnvelope(conta, { ...entidade, versao })) }
}

export const foiRemovido = async (tx: Db, conta: Conta, chaves: Chaves, id: string): Promise<boolean> =>
  Boolean(await localizar(tx, conta, chaves, id, false, "tombstoned"))

// Cria ou versiona. `plano.id` deve ser o id canônico, como `lerPlano` o devolve.
// Com `motivoRemocao`, a nova versão é o tombstone: o conteúdo fica guardado, e o plano deixa de ser lido.
export async function gravarPlano(
  tx: Db,
  conta: Conta,
  chaves: Chaves,
  plano: BusinessPlan,
  status: number,
  motivoRemocao: string | null = null,
): Promise<Efeito> {
  const { accountHash } = conta
  const situacao = motivoRemocao ? "tombstoned" : "active"
  const atual = await localizar(tx, conta, chaves, plano.id, true)
  const entityId = atual?.entityId ?? randomUUID()
  const versao = (atual?.currentVersion ?? 0) + 1
  const natural = atual?.naturalKeyHash ?? naturalKeyHash(chaves, TIPO, plano.id)
  const canonicalFingerprint = impressaoDoPlano(conta, plano)
  const conteudo = {
    canonicalFingerprint,
    payloadJsonb: { versaoSchema: VERSAO_SCHEMA },
    piiEnvelope: selarJson(plano, conta.dek, contexto(conta, natural, versao)),
  }

  if (atual) {
    await tx
      .update(entidades)
      .set({ ...conteudo, currentVersion: versao, status: situacao, tombstoneReason: motivoRemocao })
      .where(and(eq(entidades.accountHash, accountHash), eq(entidades.entityId, entityId)))
  } else {
    await tx.insert(entidades).values({ ...conteudo, accountHash, entityId, entityType: TIPO, naturalKeyHash: natural })
  }
  await tx
    .insert(versoesEntidade)
    .values({ ...conteudo, accountHash, entityId, version: versao, statusAtVersion: situacao, createdByActor: conta.ator.id })
  return { entityId, versao, status, antes: atual?.canonicalFingerprint ?? null, depois: canonicalFingerprint }
}

// A resposta sai da versão que o pedido gravou: no replay, o plano pode já ter mudado.
async function lerVersao(tx: Db, conta: Conta, entityId: string, versao: number): Promise<BusinessPlan> {
  const [linha] = await tx
    .select({ naturalKeyHash: entidades.naturalKeyHash, versao: versoesEntidade.version, piiEnvelope: versoesEntidade.piiEnvelope })
    .from(versoesEntidade)
    .innerJoin(
      entidades,
      and(eq(entidades.accountHash, versoesEntidade.accountHash), eq(entidades.entityId, versoesEntidade.entityId)),
    )
    .where(
      and(
        eq(versoesEntidade.accountHash, conta.accountHash),
        eq(versoesEntidade.entityId, entityId),
        eq(versoesEntidade.version, versao),
      ),
    )
  return businessPlanSchema.parse(abrirEnvelope(conta, linha))
}

function erroDoResultado(r: Exclude<Resultado, { entityId: string }>, id: string): Error {
  if (r.tipo === "recusado" && r.motivo === NAO_ENCONTRADO.recusa) return new PlanoNaoEncontradoError(id)
  if (r.tipo === "pendente") return new IdempotenciaError(202, "Esta gravação aguarda aprovação.")
  if (r.tipo === "em_andamento")
    return new IdempotenciaError(409, "Esta gravação ainda está em andamento. Tente novamente em instantes.", r.esperarS)
  if (r.tipo === "divergente") return new IdempotenciaError(409, "Esta chave de idempotência já foi usada com outro conteúdo.")
  return new IdempotenciaError(409, "Esta gravação não pode ser repetida com a mesma chave.")
}

export function criarRepositorioSql(db: Db, chaves: Chaves, acesso: Acesso | null = null): PlanRepository {
  const entrar = async () => {
    await conferirChaveMestra(db, chaves)
    return abrirConta(db, chaves, acesso)
  }

  const gravar = async (id: string, pedido: Pedido, efeito: (tx: Db, conta: Conta) => Promise<Efeito | Recusa>) => {
    const conta = await entrar()
    const r = await executar(db, conta, pedido, (tx) => efeito(tx, conta))
    if (!("entityId" in r)) throw erroDoResultado(r, id)
    return comConta(db, conta, (tx) => lerVersao(tx, conta, r.entityId, r.versao))
  }

  return {
    async listar() {
      const conta = await entrar()
      const linhas = await comConta(db, conta, (tx) =>
        tx
          .select({ naturalKeyHash: entidades.naturalKeyHash, versao: entidades.currentVersion, piiEnvelope: entidades.piiEnvelope })
          .from(entidades)
          .where(and(eq(entidades.accountHash, conta.accountHash), eq(entidades.entityType, TIPO), eq(entidades.status, "active"))),
      )
      // Sem o schema: o resumo só usa campos que todo plano gravado tem, e validar cada plano inteiro custaria mais.
      return linhas
        .map((linha) => resumoDoPlano(abrirEnvelope(conta, linha) as BusinessPlan))
        .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    },

    async obter(id) {
      if (!idValido(id)) return null
      const conta = await entrar()
      const lido = await comConta(db, conta, (tx) => lerPlano(tx, conta, chaves, id))
      return lido?.plano ?? null
    },

    async criar(nome, chave = randomUUID()) {
      const plano = planoPadrao(nome)
      return gravar(plano.id, { operacao: "plano.criar", chave, conteudo: { nome } }, (tx, conta) =>
        gravarPlano(tx, conta, chaves, plano, 201),
      )
    },

    async salvarSecao(id, secao, dados, chave = randomUUID()) {
      const valor = schemasSalvaveis[secao].parse(dados)
      if (!idValido(id)) throw new PlanoNaoEncontradoError(id)
      const pedido = { operacao: "plano.salvar_secao", chave, conteudo: { id, secao, dados: valor } }
      return gravar(id, pedido, async (tx, conta) => {
        // A trava vem antes da leitura: gravações do mesmo plano se enfileiram e nenhuma seção se perde.
        const atual = await lerPlano(tx, conta, chaves, id, true)
        if (!atual) return NAO_ENCONTRADO
        const agora = new Date().toISOString()
        const atualizadoEm = agora > atual.plano.atualizadoEm ? agora : atual.plano.atualizadoEm
        const efeito = await gravarPlano(tx, conta, chaves, { ...atual.plano, [secao]: valor, atualizadoEm }, 200)
        return { ...efeito, delta: { secao } }
      })
    },

    async recusar(acao, motivo, chave) {
      await auditarRecusa(db, await entrar(), acao, motivo, chave)
    },
  }
}
