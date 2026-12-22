import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"

const agora = () => timestamp("atualizado_em", { withTimezone: true, mode: "date" }).notNull().defaultNow()

const instante = (nome: string) => timestamp(nome, { withTimezone: true, mode: "date" })

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  name: varchar("name", { length: 255 }),
  avatarUrl: text("avatar_url"),
  createdAt: instante("created_at").notNull().defaultNow(),
  updatedAt: instante("updated_at").notNull().defaultNow(),
})

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 50 }).notNull(),
    providerAccountId: varchar("provider_account_id", { length: 255 }).notNull(),
    accessTokenEncrypted: text("access_token_encrypted"),
    refreshTokenEncrypted: text("refresh_token_encrypted"),
    tokenExpiresAt: instante("token_expires_at"),
    scope: text("scope"),
    createdAt: instante("created_at").notNull().defaultNow(),
    updatedAt: instante("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("uq_provider_account").on(t.provider, t.providerAccountId),
    index("idx_oauth_accounts_user_id").on(t.userId),
  ],
)

// Guarda só o hash do token: quem ler o banco não consegue usar a sessão.
// Uma linha por login, mantida depois de sair ou expirar: as alterações dos planos apontam para ela.
export const sessoes = pgTable(
  "sessoes",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiraEm: instante("expira_em").notNull(),
    criadoEm: instante("criado_em").notNull().defaultNow(),
    encerradaEm: instante("encerrada_em"),
  },
  (t) => [index("sessoes_user_id_idx").on(t.userId)],
)

export const planos = pgTable(
  "planos",
  {
    id: text("id").primaryKey(),
    nome: text("nome").notNull(),
    empresa: text("empresa").notNull().default(""),
    criadoEm: timestamp("criado_em", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    atualizadoEm: agora(),
    versaoSchema: integer("versao_schema").notNull().default(1),
    // Sem dono (planos anteriores ao login) o plano não aparece para ninguém.
    usuarioId: uuid("usuario_id").references(() => users.id, { onDelete: "restrict" }),
  },
  (t) => [
    check("planos_id_check", sql`${t.id} ~ '^[a-zA-Z0-9_-]+$'`),
    index("planos_atualizado_em_idx").on(t.atualizadoEm.desc()),
    index("planos_usuario_id_idx").on(t.usuarioId),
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

// Quem mudou o quê e quando, uma linha por gravação; o conteúdo anterior não é guardado.
export const planoAlteracoes = pgTable(
  "plano_alteracoes",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    planoId: text("plano_id").notNull().references(() => planos.id, { onDelete: "cascade" }),
    secao: text("secao").notNull(),
    sessaoHash: text("sessao_hash").notNull().references(() => sessoes.tokenHash, { onDelete: "restrict" }),
    criadoEm: instante("criado_em").notNull().defaultNow(),
  },
  (t) => [
    index("plano_alteracoes_plano_id_idx").on(t.planoId, t.criadoEm),
    index("plano_alteracoes_sessao_hash_idx").on(t.sessaoHash),
    check(
      "plano_alteracoes_secao_check",
      sql`${t.secao} in ('criacao','capa','sumario','mercado','fofa','marketing','operacional','financeiro','parecer','avaliacoes')`,
    ),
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
