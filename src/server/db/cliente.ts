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

// Com TEST_DATABASE_URL (CI), roda o mesmo contrato num Postgres real: aplica as migrações e esvazia
// as tabelas a cada chamada. Os arquivos de teste precisam rodar em série (--no-file-parallelism).
let dbReal: ReturnType<typeof drizzle<typeof schema>> | undefined

async function criarDbTesteReal(url: string): Promise<Db> {
  const [{ drizzle: drizzlePg }, { migrate }, { sql }] = await Promise.all([
    import("drizzle-orm/postgres-js"),
    import("drizzle-orm/postgres-js/migrator"),
    import("drizzle-orm"),
  ])
  // Uma conexão por processo de teste: criar cliente a cada teste esgotaria max_connections.
  const db = (dbReal ??= drizzlePg(postgres(url, { max: 5 }), { schema }))
  await migrate(db, { migrationsFolder: "./drizzle" })
  await db.execute(sql`truncate table planos, plano_secoes, plano_avaliacoes cascade`)
  return db
}

// PGlite só é carregado aqui (testes), para não entrar no bundle do servidor.
export async function criarDbTeste(): Promise<Db> {
  const urlReal = process.env.TEST_DATABASE_URL
  if (urlReal) return criarDbTesteReal(urlReal)
  const [{ PGlite }, { drizzle: drizzlePglite }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ])
  const db = drizzlePglite(new PGlite(), { schema })
  await migrate(db, { migrationsFolder: "./drizzle" })
  return db
}
