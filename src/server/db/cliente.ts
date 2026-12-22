import { drizzle } from "drizzle-orm/postgres-js"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import postgres from "postgres"
import { ErroOperacional } from "@/server/erro-operacional"
import { dirChaves, lerSenhaDoApp } from "@/server/seguranca/chaves"
import * as schema from "./schema"

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

const abrir = (url: string, opcoes: { connect_timeout?: number }) =>
  drizzle(postgres(urlDoApp(url, dirChaves()), { max: 5, ...opcoes }), { schema })

const porUrl = new Map<string, ReturnType<typeof abrir>>()

// A senha do login do app fica na pasta de chaves, e não na URL. Qualquer outra URL passa intacta.
export function urlDoApp(url: string, dir: string): string {
  const completa = new URL(url)
  if (completa.username !== "criarce_app" || completa.password) return url
  const senha = lerSenhaDoApp(dir)
  if (!senha) throw new ErroOperacional("Falta a senha do login criarce_app. Rode `npm run db:migrar` e confira a pasta indicada em CHAVES_DIR.")
  completa.password = senha
  return completa.href
}

// A conexão só abre na primeira consulta (postgres.js é preguiçoso); uma instância por URL.
// connect_timeout padrão de 10 s (o do postgres.js é 30 s); `?connect_timeout=` na URL tem prioridade.
export function criarDb(url: string): Db {
  const existente = porUrl.get(url)
  if (existente) return existente
  // O erro do new URL() guarda a URL inteira, com a senha, e iria para o log.
  if (!URL.canParse(url)) throw new ErroOperacional("DATABASE_URL não é uma URL válida")
  const timeout = new URL(url).searchParams.has("connect_timeout") ? {} : { connect_timeout: 10 }
  const db = abrir(url, timeout)
  porUrl.set(url, db)
  return db
}

// Para os scripts: sem conexões abertas, o processo termina sozinho.
export async function encerrarDb(): Promise<void> {
  const abertas = [...porUrl.values()]
  porUrl.clear()
  await Promise.all(abertas.map((db) => db.$client.end({ timeout: 5 })))
}
