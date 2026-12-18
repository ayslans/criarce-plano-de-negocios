import { drizzle } from "drizzle-orm/postgres-js"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import postgres from "postgres"
import * as schema from "./schema"

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

const porUrl = new Map<string, Db>()

// A conexão só abre na primeira consulta (postgres.js é preguiçoso); uma instância por URL.
// connect_timeout padrão de 10 s (o do postgres.js é 30 s); `?connect_timeout=` na URL tem prioridade.
export function criarDb(url: string): Db {
  const existente = porUrl.get(url)
  if (existente) return existente
  const timeout = new URL(url).searchParams.has("connect_timeout") ? {} : { connect_timeout: 10 }
  const db = drizzle(postgres(url, { max: 5, ...timeout }), { schema })
  porUrl.set(url, db)
  return db
}

// PGlite só é carregado aqui (testes), para não entrar no bundle do servidor.
export async function criarDbTeste(): Promise<Db> {
  const [{ PGlite }, { drizzle: drizzlePglite }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ])
  const db = drizzlePglite(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: "./drizzle" })
  return db
}
