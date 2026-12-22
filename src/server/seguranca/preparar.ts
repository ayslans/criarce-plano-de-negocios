import { sql } from "drizzle-orm"
import type { Db } from "@/server/db/cliente"
import { chaveMestra } from "@/server/db/schema"
import { ErroOperacional } from "@/server/erro-operacional"
import { semMensagem } from "@/server/respostas-api"
import { criarSegredo, derivarChaves, impressaoDaChave, lerMestra, type Chaves } from "./chaves"
import { ChaveMestraError } from "./conta"

// Enfileira preparos simultâneos sem impedir a leitura pelo app.
const travar = (tx: Db) => tx.execute(sql`lock table ${chaveMestra} in share row exclusive mode`)

// Quem lê isto acabou de rodar db:migrar: a mensagem padrão, que manda rodá-lo, não ajudaria.
const chavePerdida = () =>
  new ChaveMestraError(
    undefined,
    "O banco já usa uma chave mestra, e o arquivo `mestra` está ausente ou é de outro banco. Restaure o arquivo do backup ou corrija CHAVES_DIR. Uma chave nova não abriria os planos gravados.",
  )

// Única função que gera a chave mestra, e só enquanto o banco não tem a impressão de nenhuma.
// O arquivo vem antes da impressão: se o processo cair entre os dois, a próxima execução o aproveita.
export function prepararChaves(db: Db, dir: string): Promise<Chaves> {
  return db.transaction(async (tx) => {
    await travar(tx)
    const [gravada] = await tx.select().from(chaveMestra)
    const mestra = gravada ? lerMestra(dir) : Buffer.from(criarSegredo(dir, "mestra"), "hex")
    if (!mestra) throw chavePerdida()
    const chaves = derivarChaves(mestra)
    const impressao = impressaoDaChave(chaves)
    if (gravada && gravada.impressao !== impressao) throw chavePerdida()
    if (!gravada) await tx.insert(chaveMestra).values({ impressao })
    return chaves
  })
}

export async function prepararLoginDoApp(db: Db, dir: string): Promise<void> {
  const senha = criarSegredo(dir, "senha-app")
  try {
    await db.transaction(async (tx) => {
      // Dois ALTER ROLE ao mesmo tempo no mesmo papel falham.
      await travar(tx)
      // O log do servidor guardaria o comando, com a senha, se ele falhasse, demorasse ou se todo comando fosse registrado.
      await tx.execute(sql`set local log_statement = 'none'`)
      await tx.execute(sql`set local log_min_error_statement = 'panic'`)
      await tx.execute(sql`set local log_min_duration_statement = -1`)
      // ALTER ROLE não aceita parâmetro; `criarSegredo` só devolve 64 dígitos hexadecimais, sem nada a escapar.
      await tx.execute(sql.raw(`alter role criarce_app password '${senha}'`))
    })
  } catch (erro) {
    // Sem `cause`: o erro original traz a consulta, com a senha.
    const { code, name } = semMensagem(erro)
    throw new ErroOperacional(`Não foi possível definir a senha do login criarce_app: ${code ?? name}`)
  }
}
