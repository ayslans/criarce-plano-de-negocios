import { readdir } from "node:fs/promises"
import { isDeepStrictEqual } from "node:util"
import { eq } from "drizzle-orm"
import { ZodError } from "zod"
import { idValido } from "@/features/plano/secoes-salvaveis"
import type { Acesso } from "@/server/auth/sessoes"
import type { Db } from "@/server/db/cliente"
import { planos, users } from "@/server/db/schema"
import { ErroOperacional } from "@/server/erro-operacional"
import { executar, type Recusa } from "@/server/idempotencia/executor"
import type { PlanRepository } from "@/server/plan-repository"
import { foiRemovido, gravarPlano, lerPlano } from "@/server/plan-repository-sql"
import { lerPlanoLegado } from "@/server/planos-legados"
import { semMensagem } from "@/server/respostas-api"
import { hashRequisicao } from "@/server/seguranca/canonico"
import type { Chaves } from "@/server/seguranca/chaves"
import { abrirConta, ChaveMestraError, comConta, conferirChaveMestra, ContaInativaError, type Conta } from "@/server/seguranca/conta"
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
    const causa = (erro as NodeJS.ErrnoException).code
    throw new ErroOperacional(`Diretório de planos não encontrado ou ilegível: ${dir} (${causa}). Defina PLANS_DIR com a pasta dos planos .json (padrão: data/plans).`)
  })
  return arquivos.filter((a) => a.endsWith(".json")).map((a) => a.slice(0, -5))
}

type Dono = Pick<Acesso, "usuarioId"> | null

// O banco já tem o plano, igual ou mais novo que a origem.
const JA_ATUAL: Recusa = { recusa: "destino_atual", status: 409 }
// Recriar um plano removido devolveria a `sem-login` o que já foi vinculado a uma pessoa.
const REMOVIDO: Recusa = { recusa: "destino_removido", status: 409 }
const MUDOU: Recusa = { recusa: "origem_mudou", status: 409 }
const SEM_NOVIDADE = [JA_ATUAL.recusa, REMOVIDO.recusa]

// As chaves de `avaliacoes` são texto livre.
const campo = (path: PropertyKey[]) => (path[0] === "avaliacoes" ? "avaliacoes" : path.join("."))

// Só código, nome e, no Zod, os campos: a mensagem do JSON.parse cita o arquivo, e a do Drizzle, os valores da consulta.
export function descrever(erro: unknown): string {
  if ([ErroOperacional, ChaveMestraError, ContaInativaError].some((tipo) => erro instanceof tipo)) return (erro as Error).message
  if (erro instanceof ZodError) return `${erro.name}: ${erro.issues.map(({ path }) => campo(path)).join(", ")}`
  const { code, name } = semMensagem(erro)
  return code ? `${name} (${code})` : name
}

const datasValidas = ({ criadoEm, atualizadoEm }: BusinessPlan) => [criadoEm, atualizadoEm].every((data) => !Number.isNaN(Date.parse(data)))

const normalizar = (plano: BusinessPlan): BusinessPlan => ({
  ...plano,
  criadoEm: new Date(plano.criadoEm).toISOString(),
  atualizadoEm: new Date(plano.atualizadoEm).toISOString(),
})

// A conta é da pessoa, ou de `sem-login`; o ator é o sistema, porque um script não é uma sessão.
const contaDoSistema = async (db: Db, chaves: Chaves, dono: Dono, id: string): Promise<Conta> => ({
  ...(await abrirConta(db, chaves, dono && { ...dono, sessaoHash: "" })),
  ator: { tipo: "system", id },
})

// O pedido identifica a versão da origem, não o conteúdo: uma seção nova no schema não pode parecer divergência.
// `versao` só existe quando a origem está no banco; ela muda a cada gravação, mesmo que a data não mude.
function pedidoDaVersao(conta: Conta, prefixo: string, operacao: string, { id, atualizadoEm }: BusinessPlan, versao?: number) {
  const conteudo = { id, atualizadoEm, versao }
  return { operacao, chave: `${prefixo}:${hashRequisicao(conta.dek, operacao, conteudo)}`, conteudo }
}

const OPERACOES = { importar: "plano.importar", migracao: "plano.migrar", vincular: "plano.vincular" }

async function copiar(db: Db, conta: Conta, chaves: Chaves, plano: BusinessPlan, prefixo: keyof typeof OPERACOES, versao?: number) {
  const { id, atualizadoEm } = plano
  const r = await executar(db, conta, pedidoDaVersao(conta, prefixo, OPERACOES[prefixo], plano, versao), async (tx) => {
    const atual = await lerPlano(tx, conta, chaves, id, true)
    // A data não diz qual vale, e o vínculo removeria a origem. É erro, e não recusa, para a chave não guardar o resultado.
    if (prefixo === "vincular" && atual?.plano.atualizadoEm === atualizadoEm && !isDeepStrictEqual({ ...atual.plano, id }, plano))
      throw new ErroOperacional(
        "A pessoa já tem este plano com a mesma data e conteúdo diferente. Nada foi alterado. Para manter a versão dela, a pessoa salva o plano uma vez e você repete o comando.",
      )
    if (atual && atualizadoEm <= atual.plano.atualizadoEm) return JA_ATUAL
    // O vínculo é um pedido explícito e remove a origem em seguida: precisa sempre deixar o plano no destino.
    if (!atual && prefixo !== "vincular" && (await foiRemovido(tx, conta, chaves, id))) return REMOVIDO
    // Com alias, o conteúdo vai para o plano canônico e mantém o id dele.
    return gravarPlano(tx, conta, chaves, { ...plano, id: atual?.plano.id ?? id }, atual ? 200 : 201)
  })
  if (r.tipo === "executado") return r.status === 201 ? "inseridos" : "atualizados"
  return r.tipo === "repetido" || (r.tipo === "recusado" && SEM_NOVIDADE.includes(r.motivo)) ? "ignorados" : null
}

// Só estes erros são de um plano: conteúdo fora do schema, arquivo que não é JSON e conta suspensa.
const DO_PLANO = [ZodError, SyntaxError, ContaInativaError]

// Cada plano roda em transação própria, com a linha bloqueada; defeito em um plano não interrompe os demais.
async function copiarCada(
  ids: Iterable<string>,
  obter: (id: string) => Promise<BusinessPlan | null>,
  gravar: (plano: BusinessPlan) => ReturnType<typeof copiar>,
): Promise<ResultadoMigracao> {
  const resultado: ResultadoMigracao = { inseridos: 0, atualizados: 0, ignorados: 0, falhas: [] }
  const falhar = (id: string, erro: string) => resultado.falhas.push({ id, erro })
  for (const id of ids) {
    try {
      const plano = await obter(id)
      if (!plano) falhar(id, "plano não encontrado na origem")
      else if (!idValido(plano.id)) falhar(id, "id de plano inválido")
      else if (!datasValidas(plano)) falhar(id, "data inválida")
      else {
        const situacao = await gravar(normalizar(plano))
        if (situacao) resultado[situacao]++
        else falhar(id, "gravação recusada")
      }
    } catch (erro) {
      // Sem banco, sem disco ou com outra chave, a falha não é do plano: seguir daria uma conversão incompleta por concluída.
      if (!DO_PLANO.some((tipo) => erro instanceof tipo)) throw erro
      falhar(id, descrever(erro))
    }
  }
  return resultado
}

// Idempotente: insere o que falta, atualiza só se a origem for mais nova (comparando instantes), ignora o resto.
export async function migrarPlanos(
  origem: PlanRepository,
  db: Db,
  ids: string[],
  chaves: Chaves,
  dono: Dono = null,
): Promise<ResultadoMigracao> {
  await conferirChaveMestra(db, chaves)
  const conta = await contaDoSistema(db, chaves, dono, "importacao")
  return copiarCada(ids, origem.obter, (plano) => copiar(db, conta, chaves, plano, "importar"))
}

// Copia os planos das tabelas antigas, que só são lidas, para a conta do dono de cada um.
export async function migrarLegados(db: Db, chaves: Chaves): Promise<ResultadoMigracao> {
  await conferirChaveMestra(db, chaves)
  const linhas = await db.select({ id: planos.id, usuarioId: planos.usuarioId }).from(planos).orderBy(planos.id)
  const donos = new Map(linhas.map(({ id, usuarioId }) => [id, usuarioId && { usuarioId }]))
  return copiarCada(donos.keys(), (id) => lerPlanoLegado(db, id), async (plano) => {
    const conta = await contaDoSistema(db, chaves, donos.get(plano.id) || null, "migracao")
    return copiar(db, conta, chaves, plano, "migracao")
  })
}

export async function donoPorEmail(db: Db, email: string): Promise<Dono> {
  const [usuario] = await db.select({ usuarioId: users.id }).from(users).where(eq(users.email, email.trim().toLowerCase()))
  return usuario ?? null
}

// Destino primeiro, origem depois: uma queda no meio deixa o plano nas duas contas, e repetir conclui.
export async function vincularPlano(
  db: Db,
  chaves: Chaves,
  email: string,
  id: string,
): Promise<"vinculado" | "usuario_inexistente" | "plano_inexistente"> {
  await conferirChaveMestra(db, chaves)
  const dono = await donoPorEmail(db, email)
  if (!dono) return "usuario_inexistente"
  const origem = await contaDoSistema(db, chaves, null, "vinculo")
  const lido = await comConta(db, origem, (tx) => lerPlano(tx, origem, chaves, id))
  if (!lido) return "plano_inexistente"

  const { plano, versao, entityId } = lido
  const destino = await contaDoSistema(db, chaves, dono, "vinculo")
  if (!(await copiar(db, destino, chaves, plano, "vincular", versao)))
    throw new ErroOperacional("A cópia para a conta da pessoa foi recusada. Nada foi removido.")

  const r = await executar(db, origem, pedidoDaVersao(origem, "remover", "plano.remover", plano, versao), async (tx) => {
    const atual = await lerPlano(tx, origem, chaves, plano.id, true)
    if (atual?.entityId !== entityId || atual.versao !== versao) return MUDOU
    return gravarPlano(tx, origem, chaves, plano, 200, "vinculado")
  })
  if ("entityId" in r) return "vinculado"
  // Gravado depois da cópia: a versão nova também precisa chegar ao destino.
  if (r.tipo === "recusado" && r.motivo === MUDOU.recusa) return vincularPlano(db, chaves, email, id)
  throw new ErroOperacional("O plano foi copiado para a pessoa, mas a remoção na conta sem dono foi recusada. Rode o comando de novo.")
}
