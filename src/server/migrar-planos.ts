import { readdir } from "node:fs/promises"
import { ZodError } from "zod"
import { idValido } from "@/features/plano/secoes-salvaveis"
import type { Acesso } from "@/server/auth/sessoes"
import type { Db } from "@/server/db/cliente"
import { executar, type Recusa } from "@/server/idempotencia/executor"
import type { PlanRepository } from "@/server/plan-repository"
import { gravarPlano, lerPlano } from "@/server/plan-repository-sql"
import { semMensagem } from "@/server/respostas-api"
import { sha256 } from "@/server/seguranca/canonico"
import type { Chaves } from "@/server/seguranca/chaves"
import { abrirConta, conferirChaveMestra, type Conta } from "@/server/seguranca/conta"
import type { BusinessPlan } from "@/types/business-plan"

export type ResultadoMigracao = {
  inseridos: number
  atualizados: number
  ignorados: number
  falhas: { id: string; erro: string }[]
}

// Ids de todos os planos .json do diretório, inclusive os corrompidos (que `listar` esconderia).
// Diretório ausente ou ilegível lança: contagem zero não pode passar por migração bem-sucedida.
export async function idsDoDiretorio(dir: string): Promise<string[]> {
  const arquivos = await readdir(dir).catch((erro: unknown) => {
    throw new Error(`Diretório de planos não encontrado ou ilegível: ${dir}`, { cause: erro })
  })
  return arquivos.filter((a) => a.endsWith(".json")).map((a) => a.slice(0, -5))
}

// O banco já tem o plano, igual ou mais novo que a origem.
const JA_ATUAL: Recusa = { recusa: "destino_atual", status: 409 }

// Só código, nome e, no Zod, os campos: a mensagem do JSON.parse cita o arquivo, e a do Drizzle, os valores da consulta.
function descrever(erro: unknown): string {
  if (erro instanceof ZodError) return `${erro.name}: ${erro.issues.map(({ path }) => path.join(".")).join(", ")}`
  const { code, name } = semMensagem(erro)
  return code ? `${name} (${code})` : name
}

const normalizar = (plano: BusinessPlan): BusinessPlan => ({
  ...plano,
  criadoEm: new Date(plano.criadoEm).toISOString(),
  atualizadoEm: new Date(plano.atualizadoEm).toISOString(),
})

async function importar(db: Db, conta: Conta, chaves: Chaves, plano: BusinessPlan) {
  const { id, atualizadoEm } = plano
  // O pedido é a versão da origem, não o conteúdo: uma seção nova no schema não pode parecer divergência.
  const pedido = { operacao: "plano.importar", chave: `importar:${sha256(`${id}|${atualizadoEm}`)}`, conteudo: { id, atualizadoEm } }
  const r = await executar(db, conta, pedido, async (tx) => {
    const atual = await lerPlano(tx, conta, chaves, id, true)
    if (atual && atualizadoEm <= atual.plano.atualizadoEm) return JA_ATUAL
    // Com alias, o conteúdo vai para o plano canônico e mantém o id dele.
    return gravarPlano(tx, conta, chaves, { ...plano, id: atual?.plano.id ?? id }, atual ? 200 : 201)
  })
  if (r.tipo === "executado") return r.status === 201 ? "inseridos" : "atualizados"
  return r.tipo === "repetido" || (r.tipo === "recusado" && r.motivo === JA_ATUAL.recusa) ? "ignorados" : null
}

// Idempotente: insere o que falta, atualiza só se a origem for mais nova (comparando instantes), ignora o resto.
// Cada plano roda em transação própria, com a linha bloqueada; falha em um plano não interrompe os demais.
export async function migrarPlanos(
  origem: PlanRepository,
  db: Db,
  ids: string[],
  chaves: Chaves,
  acesso: Acesso | null = null,
): Promise<ResultadoMigracao> {
  await conferirChaveMestra(db, chaves)
  // Importar não é uma sessão: a conta é da pessoa, o ator é o sistema.
  const conta: Conta = { ...(await abrirConta(db, chaves, acesso)), ator: { tipo: "system", id: "importacao" } }
  const resultado: ResultadoMigracao = { inseridos: 0, atualizados: 0, ignorados: 0, falhas: [] }
  const falhar = (id: string, erro: string) => resultado.falhas.push({ id, erro })
  for (const id of ids) {
    try {
      const plano = await origem.obter(id)
      if (!plano) falhar(id, "plano não encontrado na origem")
      else if (!idValido(plano.id)) falhar(id, "id de plano inválido")
      else {
        const situacao = await importar(db, conta, chaves, normalizar(plano))
        if (situacao) resultado[situacao]++
        else falhar(id, "importação recusada")
      }
    } catch (erro) {
      falhar(id, descrever(erro))
    }
  }
  return resultado
}
