import { randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm"
import { z } from "zod"
import type { Db } from "@/server/db/cliente"
import { senhasLogin, sessoes, users } from "@/server/db/schema"

const MAX_TENTATIVAS = 10
const TAMANHO_HASH = 32
// Custo recomendado pela OWASP, com 32 MB por cálculo. Ao mudar, troque também a versão do hash gravado.
const CUSTO = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const VERSAO = "scrypt-15-8-3"

// Sem trim: espaço faz parte da senha. NFKC: o mesmo acento digitado em aparelhos diferentes dá o mesmo hash.
export const senhaSchema = z.string().min(1).max(128).transform((senha) => senha.normalize("NFKC"))
export const novaSenhaSchema = z.string().min(8).max(128).transform((senha) => senha.normalize("NFKC"))

const derivar = (senha: string, sal: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(senha, sal, TAMANHO_HASH, CUSTO, (erro, hash) => (erro ? reject(erro) : resolve(hash))))

export async function hashSenha(senha: string): Promise<string> {
  const sal = randomBytes(16)
  return [VERSAO, sal.toString("base64"), (await derivar(senha, sal)).toString("base64")].join(":")
}

// Sem hash (e-mail desconhecido, sem senha ou bloqueado) o cálculo é feito assim mesmo: o tempo não revela quem tem conta.
export async function senhaConfere(senha: string, gravado: string | undefined): Promise<boolean> {
  const [, sal, hash] = gravado?.split(":") ?? []
  const calculado = await derivar(senha, sal ? Buffer.from(sal, "base64") : randomBytes(16))
  return Boolean(hash) && timingSafeEqual(calculado, Buffer.from(hash, "base64"))
}

// Quem chama já conferiu o código enviado ao e-mail. Sessões abertas caem: quem entrou com a senha antiga sai.
export async function gravarSenha(db: Db, userId: string, senha: string): Promise<void> {
  const nova = { senhaHash: await hashSenha(senha), tentativas: 0, atualizadoEm: new Date() }
  await db.transaction(async (tx) => {
    await tx.insert(senhasLogin).values({ userId, ...nova }).onConflictDoUpdate({ target: senhasLogin.userId, set: nova })
    await tx.update(sessoes).set({ encerradaEm: new Date() }).where(and(eq(sessoes.userId, userId), isNull(sessoes.encerradaEm)))
  })
}

// Devolve o id do usuário, ou null sem dizer o motivo.
export async function conferirSenha(db: Db, email: string, senha: string): Promise<string | null> {
  const janelaVencida = lt(senhasLogin.janelaEm, sql`now() - interval '15 minutes'`)
  // A tentativa é contada antes da comparação: tentativas em paralelo não passam do limite.
  const [conta] = await db
    .update(senhasLogin)
    .set({
      tentativas: sql`case when ${janelaVencida} then 1 else ${senhasLogin.tentativas} + 1 end`,
      janelaEm: sql`case when ${janelaVencida} then now() else ${senhasLogin.janelaEm} end`,
    })
    .where(
      and(
        inArray(senhasLogin.userId, db.select({ id: users.id }).from(users).where(eq(users.email, email))),
        or(janelaVencida, lt(senhasLogin.tentativas, MAX_TENTATIVAS)),
      ),
    )
    .returning({ userId: senhasLogin.userId, senhaHash: senhasLogin.senhaHash })
  if (!(await senhaConfere(senha, conta?.senhaHash))) return null

  await db.update(senhasLogin).set({ tentativas: 0 }).where(eq(senhasLogin.userId, conta.userId))
  return conta.userId
}