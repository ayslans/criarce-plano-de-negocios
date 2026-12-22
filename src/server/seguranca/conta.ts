import { randomBytes, randomUUID } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import type { Acesso } from "@/server/auth/sessoes"
import type { Db } from "@/server/db/cliente"
import { acoesAuditadas, chaveMestra, contas } from "@/server/db/schema"
import { accountHash, impressaoDaChave, type Chaves } from "./chaves"
import { abrir, selar } from "./envelope"

export const SEM_LOGIN = "sem-login"

export type Conta = { accountHash: string; dek: Buffer; ator: { tipo: "user" | "system"; id: string } }

export class ContaInativaError extends Error {
  constructor() {
    super("A conta não está ativa")
    this.name = "ContaInativaError"
  }
}

export class ChaveMestraError extends Error {
  constructor(
    causa?: unknown,
    mensagem = "A chave mestra não corresponde à do banco. Rode `npm run db:migrar` e confira a pasta indicada em CHAVES_DIR.",
  ) {
    super(mensagem, { cause: causa })
    this.name = "ChaveMestraError"
  }
}

// Papel e conta são locais à transação: a conexão volta limpa ao pool.
// READ COMMITTED é explícito porque quem espera um claim precisa enxergar a linha que o vencedor confirmou.
function comPapel<T>(db: Db, papel: "app_agent_rw" | "app_provisioning_rw", hash: string, tarefa: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(
    async (tx) => {
      await tx.execute(sql`set local role ${sql.identifier(papel)}`)
      await tx.execute(sql`select set_config('app.account_hash', ${hash}, true)`)
      return tarefa(tx)
    },
    { isolationLevel: "read committed" },
  )
}

// A tarefa deve usar só o `tx` recebido: pedir outra conexão aqui dentro pode travar o pool.
export const comConta = <T>(db: Db, conta: Pick<Conta, "accountHash">, tarefa: (tx: Db) => Promise<T>): Promise<T> =>
  comPapel(db, "app_agent_rw", conta.accountHash, tarefa)

const conferidas = new WeakMap<Db, string>()

export async function conferirChaveMestra(db: Db, chaves: Chaves): Promise<void> {
  const impressao = impressaoDaChave(chaves)
  if (conferidas.get(db) === impressao) return
  const conta = { accountHash: accountHash(chaves, SEM_LOGIN) }
  const [gravada] = await comConta(db, conta, (tx) => tx.select().from(chaveMestra))
  if (gravada?.impressao !== impressao) throw new ChaveMestraError()
  conferidas.set(db, impressao)
}

export async function abrirConta(db: Db, chaves: Chaves, acesso: Acesso | null): Promise<Conta> {
  const sujeito = acesso?.usuarioId ?? SEM_LOGIN
  const hash = accountHash(chaves, sujeito)
  const contexto = `dek|${hash}`

  const ler = async (tx: Db) => {
    const [linha] = await tx.select({ status: contas.status, kmsKeyRef: contas.kmsKeyRef }).from(contas).where(eq(contas.accountHash, hash))
    return linha
  }
  const criar = async (tx: Db) => {
    const kmsKeyRef = selar(randomBytes(32), chaves.cifra, contexto).toString("base64")
    await tx.insert(contas).values({ accountHash: hash, externalSubjectRef: sujeito, kmsKeyRef }).onConflictDoNothing()
    return ler(tx)
  }

  const conta = (await comConta(db, { accountHash: hash }, ler)) ?? (await comPapel(db, "app_provisioning_rw", hash, criar))
  // O sujeito já existe com outro hash: a conta nasceu com outra chave mestra.
  if (!conta) throw new ChaveMestraError()
  if (conta.status !== "active") {
    // Confirma a auditoria antes de lançar; na mesma transação, o erro a desfaria.
    await comConta(db, { accountHash: hash }, (tx) =>
      tx.insert(acoesAuditadas).values({
        accountHash: hash,
        correlationId: randomUUID(),
        actionName: "conta.abrir",
        outcome: "denied",
        metadata: { motivo: "conta_inativa" },
      }),
    )
    throw new ContaInativaError()
  }
  return {
    accountHash: hash,
    dek: abrir(Buffer.from(conta.kmsKeyRef ?? "", "base64"), chaves.cifra, contexto),
    ator: acesso ? { tipo: "user", id: acesso.sessaoHash } : { tipo: "system", id: SEM_LOGIN },
  }
}
