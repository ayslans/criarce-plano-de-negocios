import { createHmac, randomInt } from "node:crypto"
import { and, eq, gt, lt, or, sql } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { codigosLogin } from "@/server/db/schema"

export const VALIDADE_CODIGO_MIN = 10
const MAX_TENTATIVAS = 5
const MAX_ENVIOS_POR_HORA = 5

// HMAC, e não hash simples: são só um milhão de códigos, fáceis de testar por quem lesse o banco.
export const hashCodigo = (email: string, codigo: string, segredo: string) =>
  createHmac("sha256", segredo).update(`codigo-login:${email}:${codigo}`).digest("hex")

// Devolve null quando o e-mail já recebeu um código há menos de um minuto ou atingiu o limite por hora.
export async function criarCodigo(db: Db, email: string, segredo: string): Promise<string | null> {
  const umaHoraAtras = sql`now() - interval '1 hour'`
  // E-mail de quem não concluiu a entrada não fica guardado.
  await db.delete(codigosLogin).where(and(lt(codigosLogin.janelaEm, umaHoraAtras), lt(codigosLogin.expiraEm, sql`now()`)))

  const codigo = String(randomInt(1_000_000)).padStart(6, "0")
  const novo = {
    codigoHash: hashCodigo(email, codigo, segredo),
    expiraEm: sql`now() + make_interval(mins => ${VALIDADE_CODIGO_MIN})`,
  }
  const janelaVencida = lt(codigosLogin.janelaEm, umaHoraAtras)
  // Uma só instrução: pedidos simultâneos para o mesmo e-mail não passam do limite.
  const gravados = await db
    .insert(codigosLogin)
    .values({ email, ...novo })
    .onConflictDoUpdate({
      target: codigosLogin.email,
      set: {
        ...novo,
        tentativas: 0,
        enviadoEm: sql`now()`,
        envios: sql`case when ${janelaVencida} then 1 else ${codigosLogin.envios} + 1 end`,
        janelaEm: sql`case when ${janelaVencida} then now() else ${codigosLogin.janelaEm} end`,
      },
      setWhere: and(
        lt(codigosLogin.enviadoEm, sql`now() - interval '1 minute'`),
        or(janelaVencida, lt(codigosLogin.envios, MAX_ENVIOS_POR_HORA)),
      ),
    })
    .returning({ email: codigosLogin.email })
  return gravados.length ? codigo : null
}

// Uso único: entre dois pedidos simultâneos com o código certo, só um apaga a linha.
const apagar = async (db: Db, email: string, codigoHash: string) => {
  const apagados = await db
    .delete(codigosLogin)
    .where(and(eq(codigosLogin.email, email), eq(codigosLogin.codigoHash, codigoHash)))
    .returning({ email: codigosLogin.email })
  return apagados.length > 0
}

// O envio falhou: a pessoa pode pedir outro na hora.
export const descartarCodigo = (db: Db, email: string, codigo: string, segredo: string) => apagar(db, email, hashCodigo(email, codigo, segredo))

export async function consumirCodigo(db: Db, email: string, codigo: string, segredo: string): Promise<boolean> {
  // A tentativa é contada antes da comparação: tentativas em paralelo não passam do limite.
  const [valido] = await db
    .update(codigosLogin)
    .set({ tentativas: sql`${codigosLogin.tentativas} + 1` })
    .where(and(eq(codigosLogin.email, email), gt(codigosLogin.expiraEm, sql`now()`), lt(codigosLogin.tentativas, MAX_TENTATIVAS)))
    .returning({ codigoHash: codigosLogin.codigoHash })
  const recebido = hashCodigo(email, codigo, segredo)
  return valido?.codigoHash === recebido && apagar(db, email, recebido)
}
