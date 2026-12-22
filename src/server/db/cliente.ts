import { drizzle } from "drizzle-orm/postgres-js"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import postgres from "postgres"
import { dirChaves, lerSenhaDoApp, SegredoError } from "@/server/seguranca/chaves"
import * as schema from "./schema"

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

const porUrl = new Map<string, Db>()

// A senha do login do app fica na pasta de chaves, e não na URL. Qualquer outra URL passa intacta.
export function urlDoApp(url: string, dir: string): string {
  const completa = new URL(url)
  if (completa.username !== "criarce_app" || completa.password) return url
  const senha = lerSenhaDoApp(dir)
  if (!senha) throw new SegredoError("Falta a senha do login criarce_app. Rode `npm run db:migrar` e confira a pasta indicada em CHAVES_DIR.")
  completa.password = senha
  return completa.href
}

// A conexão só abre na primeira consulta (postgres.js é preguiçoso); uma instância por URL.
// connect_timeout padrão de 10 s (o do postgres.js é 30 s); `?connect_timeout=` na URL tem prioridade.
export function criarDb(url: string): Db {
  const existente = porUrl.get(url)
  if (existente) return existente
  // O erro do new URL() guarda a URL inteira, com a senha, e iria para o log.
  if (!URL.canParse(url)) throw new Error("DATABASE_URL não é uma URL válida")
  const timeout = new URL(url).searchParams.has("connect_timeout") ? {} : { connect_timeout: 10 }
  const db = drizzle(postgres(urlDoApp(url, dirChaves()), { max: 5, ...timeout }), { schema })
  porUrl.set(url, db)
  return db
}
