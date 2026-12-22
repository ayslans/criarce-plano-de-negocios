// Só para testes: não importar fora de __tests__ (PGlite não pode entrar no bundle do servidor).
import type { SQL } from "drizzle-orm"
import { drizzle } from "drizzle-orm/postgres-js"
import postgres from "postgres"
import { secaoSchemas, type SecaoPlano } from "@/features/plano/schema"
import { derivarChaves, impressaoDaChave } from "@/server/seguranca/chaves"
import type { BusinessPlan } from "@/types/business-plan"
import type { Db } from "./cliente"
import * as schema from "./schema"

// Com TEST_DATABASE_URL (CI), roda o mesmo contrato num Postgres real: aplica as migrações e esvazia
// as tabelas a cada chamada. Os arquivos de teste precisam rodar em série (--no-file-parallelism).
let dbReal: ReturnType<typeof drizzle<typeof schema>> | undefined

// Os testes esvaziam as tabelas: só aceita banco cujo nome termina em `_test` e que não seja o DATABASE_URL.
export function validarUrlTeste(url: string, urlApp = process.env.DATABASE_URL) {
  const nome = new URL(url).pathname.slice(1)
  if (!nome.endsWith("_test") || url === urlApp)
    throw new Error(
      "TEST_DATABASE_URL recusada: os testes esvaziam as tabelas, então o nome do banco deve terminar em _test e ser diferente de DATABASE_URL (ex.: criarce_test).",
    )
}

export async function criarDbTesteReal(url: string): Promise<Db> {
  validarUrlTeste(url)
  const [{ drizzle: drizzlePg }, { migrate }, { sql, is }, { PgTable }] = await Promise.all([
    import("drizzle-orm/postgres-js"),
    import("drizzle-orm/postgres-js/migrator"),
    import("drizzle-orm"),
    import("drizzle-orm/pg-core"),
  ])
  // Uma conexão por processo de teste: criar cliente a cada teste esgotaria max_connections.
  const db = (dbReal ??= drizzlePg(postgres(url, { max: 5 }), { schema }))
  await migrate(db, { migrationsFolder: "./drizzle" })
  // Tabelas vêm do schema: tabela nova entra na limpeza sozinha. O drizzle cita também o schema de cada uma.
  const tabelas = Object.values(schema).filter((t) => is(t, PgTable)).map((t) => sql`${t}`)
  await db.execute(sql`truncate table ${sql.join(tabelas, sql`, `)} cascade`)
  return db
}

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

const SECOES = Object.keys(secaoSchemas) as SecaoPlano[]

// Linhas das três tabelas antigas para um plano completo, com os horários do próprio plano.
export function linhasDoPlano(plano: BusinessPlan) {
  const criadoEm = new Date(plano.criadoEm)
  const atualizadoEm = new Date(plano.atualizadoEm)
  const planoId = plano.id
  return {
    plano: { id: planoId, nome: plano.nome, empresa: plano.capa.empresa, criadoEm, atualizadoEm },
    secoes: SECOES.map((secao) => ({ planoId, secao, dados: plano[secao], atualizadoEm })),
    avaliacoes: Object.entries(plano.avaliacoes).map(([bloco, nota]) => ({ planoId, bloco, nota, atualizadoEm })),
  }
}

// Conteúdo do arquivo `mestra` nos testes e as chaves que saem dele.
export const MESTRA_TESTE = "01".repeat(32)
export const CHAVES_TESTE = derivarChaves(Buffer.from(MESTRA_TESTE, "hex"))

// Banco como o `db:migrar` o deixa: com a impressão da chave mestra.
export async function criarDbComChave(): Promise<Db> {
  const db = await criarDbTeste()
  await db.insert(schema.chaveMestra).values({ impressao: impressaoDaChave(CHAVES_TESTE) })
  return db
}

// PGlite devolve { rows }; postgres-js devolve o array direto.
export async function linhas<T>(db: Db, consulta: SQL): Promise<T[]> {
  const r: unknown = await db.execute(consulta)
  return Array.isArray(r) ? r : (r as { rows: T[] }).rows
}
