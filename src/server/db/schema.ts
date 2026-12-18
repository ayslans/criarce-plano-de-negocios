import { sql } from "drizzle-orm"
import { check, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core"

const agora = () => timestamp("atualizado_em", { withTimezone: true, mode: "date" }).notNull().defaultNow()

export const planos = pgTable(
  "planos",
  {
    id: text("id").primaryKey(),
    nome: text("nome").notNull(),
    empresa: text("empresa").notNull().default(""),
    criadoEm: timestamp("criado_em", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    atualizadoEm: agora(),
    versaoSchema: integer("versao_schema").notNull().default(1),
  },
  (t) => [
    check("planos_id_check", sql`${t.id} ~ '^[a-zA-Z0-9_-]+$'`),
    index("planos_atualizado_em_idx").on(t.atualizadoEm.desc()),
  ],
)

export const planoSecoes = pgTable(
  "plano_secoes",
  {
    planoId: text("plano_id").notNull().references(() => planos.id, { onDelete: "cascade" }),
    secao: text("secao").notNull(),
    dados: jsonb("dados").notNull(),
    atualizadoEm: agora(),
  },
  (t) => [
    primaryKey({ columns: [t.planoId, t.secao] }),
    check(
      "plano_secoes_secao_check",
      sql`${t.secao} in ('capa','sumario','mercado','fofa','marketing','operacional','financeiro','parecer')`,
    ),
  ],
)

export const planoAvaliacoes = pgTable(
  "plano_avaliacoes",
  {
    planoId: text("plano_id").notNull().references(() => planos.id, { onDelete: "cascade" }),
    bloco: text("bloco").notNull(),
    nota: text("nota").notNull(),
    atualizadoEm: agora(),
  },
  (t) => [
    primaryKey({ columns: [t.planoId, t.bloco] }),
    check("plano_avaliacoes_nota_check", sql`${t.nota} in ('Regular','Bom','Ótimo')`),
  ],
)

// Metadados das fotos da tela de entrada; os arquivos ficam em public/portfolio.
export const startupsPortfolio = pgTable(
  "startups_portfolio",
  {
    arquivo: text("arquivo").primaryKey(),
    nome: text("nome").notNull(),
    segmento: text("segmento").notNull(),
    descricao: text("descricao").notNull(),
    ordem: integer("ordem").notNull(),
    atualizadoEm: agora(),
  },
  // Só nome de arquivo .webp simples: nada de caminho, que viraria URL na página.
  (t) => [check("startups_portfolio_arquivo_check", sql`${t.arquivo} ~ '^[a-z0-9-]+\\.webp$'`)],
)
