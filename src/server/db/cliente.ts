import { PGlite } from "@electric-sql/pglite"
import { drizzle as drizzlePglite } from "drizzle-orm/pglite"
import { migrate } from "drizzle-orm/pglite/migrator"
import { drizzle } from "drizzle-orm/postgres-js"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import postgres from "postgres"
import * as schema from "./schema"

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

const porUrl = new Map<string, Db>()

// A conexão só abre na primeira consulta (postgres.js é preguiçoso); uma instância por URL.
export function criarDb(url: string): Db {
  const existente = porUrl.get(url)
  if (existente) return existente
  const db = drizzle(postgres(url, { max: 5 }), { schema })
  porUrl.set(url, db)
  return db
}

export async function criarDbTeste(): Promise<Db> {
  const db = drizzlePglite(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: "./drizzle" })
  return db
}
