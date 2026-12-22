import { asc, sql } from "drizzle-orm"
import { connection } from "next/server"
import {
  PORTFOLIO_PADRAO,
  STARTUPS_PORTFOLIO,
  paraStartup,
  type LinhaPortfolio,
  type StartupPortfolio,
} from "@/features/entrada/startups-portfolio"
import { criarDb, type Db } from "@/server/db/cliente"
import { startupsPortfolio } from "@/server/db/schema"

export async function listarPortfolio(db: Db): Promise<LinhaPortfolio[]> {
  return db
    .select({
      nome: startupsPortfolio.nome,
      segmento: startupsPortfolio.segmento,
      descricao: startupsPortfolio.descricao,
      arquivo: startupsPortfolio.arquivo,
    })
    .from(startupsPortfolio)
    .orderBy(asc(startupsPortfolio.ordem))
}

/** Grava a lista na tabela, na ordem dada; rodar de novo atualiza os textos sem duplicar. */
export async function semearPortfolio(db: Db, linhas: readonly LinhaPortfolio[] = PORTFOLIO_PADRAO): Promise<number> {
  if (linhas.length === 0) return 0
  await db
    .insert(startupsPortfolio)
    .values(linhas.map((linha, ordem) => ({ ...linha, ordem })))
    .onConflictDoUpdate({
      target: startupsPortfolio.arquivo,
      set: {
        nome: sql`excluded.nome`,
        segmento: sql`excluded.segmento`,
        descricao: sql`excluded.descricao`,
        ordem: sql`excluded.ordem`,
        atualizadoEm: sql`now()`,
      },
    })
  return linhas.length
}

/** Startups da tela de entrada: do banco quando há DATABASE_URL; a lista padrão sem banco, com a tabela vazia ou fora do ar. */
export async function portfolioDaEntrada(): Promise<readonly StartupPortfolio[]> {
  // Sem connection() a página seria prerenderizada no build e ignoraria o DATABASE_URL do runtime; a demo estática não pode chamá-la.
  if (process.env.NEXT_PUBLIC_MODO_DEMO !== "1") await connection()
  const url = process.env.DATABASE_URL
  if (!url) return STARTUPS_PORTFOLIO
  try {
    const linhas = await listarPortfolio(criarDb(url))
    return linhas.length > 0 ? linhas.map(paraStartup) : STARTUPS_PORTFOLIO
  } catch (erro) {
    const { code, message } = erro as { code?: string; message?: string }
    console.error("Portfólio indisponível no banco; usando a lista padrão", { code, message })
    return STARTUPS_PORTFOLIO
  }
}
