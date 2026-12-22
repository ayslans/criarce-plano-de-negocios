import { sql, type AnyColumn } from "drizzle-orm"
import {
  bigint,
  boolean,
  check,
  customType,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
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

// Um código por e-mail; pedir outro substitui o anterior. Guarda só o HMAC do código.
export const codigosLogin = pgTable("codigos_login", {
  email: varchar("email", { length: 255 }).primaryKey(),
  codigoHash: text("codigo_hash").notNull(),
  tentativas: integer("tentativas").notNull().default(0),
  expiraEm: instante("expira_em").notNull(),
  enviadoEm: instante("enviado_em").notNull().defaultNow(),
  // Envios desde janela_em, para o limite por hora.
  envios: integer("envios").notNull().default(1),
  janelaEm: instante("janela_em").notNull().defaultNow(),
})

// Senha de quem escolheu ter uma; o e-mail fica em `users`. Guarda só o hash, fora de `users` para não sair nas leituras de perfil.
export const senhasLogin = pgTable("senhas_login", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  senhaHash: text("senha_hash").notNull(),
  // Tentativas sem acerto desde janela_em.
  tentativas: integer("tentativas").notNull().default(0),
  janelaEm: instante("janela_em").notNull().defaultNow(),
  atualizadoEm: agora(),
})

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

// Isolamento por conta e idempotência: docs/superpowers/specs/2026-12-22-politica-idempotencia.md, seção 3.2.
// Funções, gatilhos, papéis, privilégios e RLS ficam na migração 0006, fora do alcance do gerador.
export const security = pgSchema("security")
export const entities = pgSchema("entities")
export const idempotency = pgSchema("idempotency")
export const ledger = pgSchema("ledger")
export const audit = pgSchema("audit")

// O PGlite devolve Uint8Array; o app trabalha com Buffer.
const bytea = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (valor) => Buffer.from(valor),
})

const hex64 = (coluna: AnyColumn) => sql`${coluna} ~ '^[0-9a-f]{64}$'`

// Impressão irreversível da chave mestra: detecta chave trocada ou ausente. No máximo uma linha.
export const chaveMestra = security.table(
  "chave_mestra",
  {
    id: boolean("id").primaryKey().default(true),
    impressao: text("impressao").notNull(),
    criadoEm: instante("criado_em").notNull().defaultNow(),
  },
  (t) => [check("chave_mestra_id_check", sql`${t.id}`), check("chave_mestra_impressao_check", hex64(t.impressao))],
)

export const contas = security.table(
  "accounts",
  {
    accountHash: text("account_hash").primaryKey(),
    externalSubjectRef: text("external_subject_ref").notNull().unique(),
    status: text("status").notNull().default("active"),
    kmsKeyRef: text("kms_key_ref"),
    createdAt: instante("created_at").notNull().defaultNow(),
    updatedAt: instante("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("accounts_account_hash_check", hex64(t.accountHash)),
    check("accounts_status_check", sql`${t.status} in ('active', 'suspended', 'anonymized')`),
  ],
)

export const entidades = entities.table(
  "entity_registry",
  {
    entityId: uuid("entity_id").primaryKey().defaultRandom(),
    accountHash: text("account_hash").notNull().references(() => contas.accountHash),
    entityType: text("entity_type").notNull(),
    naturalKeyHash: text("natural_key_hash").notNull(),
    canonicalFingerprint: text("canonical_fingerprint").notNull(),
    // Só atributos não sensíveis; dado pessoal vai cifrado em pii_envelope.
    payloadJsonb: jsonb("payload_jsonb").notNull(),
    piiEnvelope: bytea("pii_envelope"),
    currentVersion: integer("current_version").notNull().default(1),
    status: text("status").notNull().default("active"),
    supersededByEntityId: uuid("superseded_by_entity_id"),
    tombstoneReason: text("tombstone_reason"),
    createdAt: instante("created_at").notNull().defaultNow(),
    updatedAt: instante("updated_at").notNull().defaultNow(),
  },
  (t) => [
    unique("uq_entity_account_id").on(t.accountHash, t.entityId),
    foreignKey({
      name: "fk_entity_superseded_same_account",
      columns: [t.accountHash, t.supersededByEntityId],
      foreignColumns: [t.accountHash, t.entityId],
    }),
    uniqueIndex("uq_entity_active_natural_key")
      .on(t.accountHash, t.entityType, t.naturalKeyHash)
      .where(sql`${t.status} = 'active'`),
    index("idx_entity_fingerprint").on(t.accountHash, t.entityType, t.canonicalFingerprint),
    check("entity_registry_entity_type_check", sql`char_length(${t.entityType}) between 2 and 64`),
    check("entity_registry_natural_key_hash_check", hex64(t.naturalKeyHash)),
    check("entity_registry_canonical_fingerprint_check", hex64(t.canonicalFingerprint)),
    check("entity_registry_current_version_check", sql`${t.currentVersion} >= 1`),
    check("entity_registry_status_check", sql`${t.status} in ('active', 'superseded', 'tombstoned', 'archived')`),
  ],
)

export const versoesEntidade = entities.table(
  "entity_versions",
  {
    accountHash: text("account_hash").notNull(),
    entityId: uuid("entity_id").notNull(),
    version: integer("version").notNull(),
    canonicalFingerprint: text("canonical_fingerprint").notNull(),
    payloadJsonb: jsonb("payload_jsonb").notNull(),
    piiEnvelope: bytea("pii_envelope"),
    statusAtVersion: text("status_at_version").notNull(),
    createdByActor: text("created_by_actor").notNull(),
    createdAt: instante("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "entity_versions_pkey", columns: [t.accountHash, t.entityId, t.version] }),
    foreignKey({
      name: "fk_version_entity_same_account",
      columns: [t.accountHash, t.entityId],
      foreignColumns: [entidades.accountHash, entidades.entityId],
    }),
    check("entity_versions_version_check", sql`${t.version} >= 1`),
    check("entity_versions_canonical_fingerprint_check", hex64(t.canonicalFingerprint)),
  ],
)

export const aliasesEntidade = entities.table(
  "entity_aliases",
  {
    accountHash: text("account_hash").notNull(),
    entityType: text("entity_type").notNull(),
    aliasNaturalKeyHash: text("alias_natural_key_hash").notNull(),
    canonicalEntityId: uuid("canonical_entity_id").notNull(),
    reason: text("reason").notNull(),
    createdAt: instante("created_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "entity_aliases_pkey", columns: [t.accountHash, t.entityType, t.aliasNaturalKeyHash] }),
    foreignKey({
      name: "fk_alias_entity_same_account",
      columns: [t.accountHash, t.canonicalEntityId],
      foreignColumns: [entidades.accountHash, entidades.entityId],
    }),
    check("entity_aliases_alias_natural_key_hash_check", hex64(t.aliasNaturalKeyHash)),
  ],
)

export const candidatosDuplicidade = entities.table(
  "dedup_candidates",
  {
    candidateId: uuid("candidate_id").primaryKey().defaultRandom(),
    accountHash: text("account_hash").notNull(),
    entityType: text("entity_type").notNull(),
    primaryEntityId: uuid("primary_entity_id").notNull(),
    secondaryEntityId: uuid("secondary_entity_id").notNull(),
    matchScore: numeric("match_score", { precision: 5, scale: 4 }).notNull(),
    matchRule: text("match_rule").notNull(),
    resolutionStatus: text("resolution_status").notNull().default("pending_review"),
    resolvedBy: text("resolved_by"),
    resolvedAt: instante("resolved_at"),
    createdAt: instante("created_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "fk_dedup_primary_same_account",
      columns: [t.accountHash, t.primaryEntityId],
      foreignColumns: [entidades.accountHash, entidades.entityId],
    }),
    foreignKey({
      name: "fk_dedup_secondary_same_account",
      columns: [t.accountHash, t.secondaryEntityId],
      foreignColumns: [entidades.accountHash, entidades.entityId],
    }),
    uniqueIndex("uq_dedup_pair_pending")
      .on(
        t.accountHash,
        sql`least(${t.primaryEntityId}, ${t.secondaryEntityId})`,
        sql`greatest(${t.primaryEntityId}, ${t.secondaryEntityId})`,
      )
      .where(sql`${t.resolutionStatus} = 'pending_review'`),
    check("dedup_candidates_match_score_check", sql`${t.matchScore} between 0 and 1`),
    check(
      "dedup_candidates_resolution_status_check",
      sql`${t.resolutionStatus} in ('pending_review', 'merged', 'distinct', 'dismissed')`,
    ),
    check("dedup_candidates_check", sql`${t.primaryEntityId} <> ${t.secondaryEntityId}`),
  ],
)

export const chavesIdempotencia = idempotency.table(
  "keys",
  {
    accountHash: text("account_hash").notNull().references(() => contas.accountHash),
    operation: text("operation").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    state: text("state").notNull(),
    responseStatus: integer("response_status"),
    responseBody: jsonb("response_body"),
    txId: uuid("tx_id"),
    attemptCount: integer("attempt_count").notNull().default(1),
    lockedUntil: instante("locked_until"),
    lastErrorCode: text("last_error_code"),
    createdAt: instante("created_at").notNull().defaultNow(),
    updatedAt: instante("updated_at").notNull().defaultNow(),
    expiresAt: instante("expires_at"),
  },
  (t) => [
    primaryKey({ name: "keys_pkey", columns: [t.accountHash, t.operation, t.idempotencyKey] }),
    index("idx_idemp_stale_processing").on(t.lockedUntil).where(sql`${t.state} = 'processing'`),
    check("keys_operation_check", sql`char_length(${t.operation}) between 2 and 96`),
    check("keys_idempotency_key_check", sql`${t.idempotencyKey} ~ '^[A-Za-z0-9:_-]{16,128}$'`),
    check("keys_request_hash_check", hex64(t.requestHash)),
    check(
      "keys_state_check",
      sql`${t.state} in ('processing', 'awaiting_approval', 'succeeded', 'failed_retryable', 'failed_terminal')`,
    ),
    check("keys_attempt_count_check", sql`${t.attemptCount} >= 1`),
    check("chk_idemp_success_response", sql`${t.state} <> 'succeeded' or ${t.responseStatus} is not null`),
  ],
)

export const transacoes = ledger.table(
  "transactions",
  {
    txId: uuid("tx_id").primaryKey().defaultRandom(),
    accountHash: text("account_hash").notNull().references(() => contas.accountHash),
    operation: text("operation").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    entityId: uuid("entity_id"),
    correlationId: uuid("correlation_id").notNull(),
    causationId: uuid("causation_id"),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id").notNull(),
    status: text("status").notNull(),
    supersedesTxId: uuid("supersedes_tx_id"),
    payloadDelta: jsonb("payload_delta").notNull().default({}),
    beforeStateHash: text("before_state_hash"),
    afterStateHash: text("after_state_hash"),
    createdAt: instante("created_at").notNull().defaultNow(),
  },
  (t) => [
    unique("uq_tx_account_id").on(t.accountHash, t.txId),
    unique("uq_tx_idempotency").on(t.accountHash, t.operation, t.idempotencyKey),
    foreignKey({
      name: "fk_tx_idempotency_key",
      columns: [t.accountHash, t.operation, t.idempotencyKey],
      foreignColumns: [chavesIdempotencia.accountHash, chavesIdempotencia.operation, chavesIdempotencia.idempotencyKey],
    }),
    foreignKey({
      name: "fk_tx_entity_same_account",
      columns: [t.accountHash, t.entityId],
      foreignColumns: [entidades.accountHash, entidades.entityId],
    }),
    foreignKey({
      name: "fk_tx_supersedes_same_account",
      columns: [t.accountHash, t.supersedesTxId],
      foreignColumns: [t.accountHash, t.txId],
    }),
    // nullsFirst é o padrão do Postgres para DESC; sem ele o índice não atende `order by created_at desc`.
    index("idx_tx_account_created").on(t.accountHash, t.createdAt.desc().nullsFirst()),
    index("idx_tx_correlation").on(t.accountHash, t.correlationId),
    check("transactions_request_hash_check", hex64(t.requestHash)),
    check("transactions_actor_type_check", sql`${t.actorType} in ('user', 'agent_afk', 'system')`),
    check("transactions_status_check", sql`${t.status} in ('committed', 'compensated', 'rejected', 'pending_approval')`),
    // Check com valor nulo passa: os hashes de estado continuam opcionais.
    check("transactions_before_state_hash_check", hex64(t.beforeStateHash)),
    check("transactions_after_state_hash_check", hex64(t.afterStateHash)),
  ],
)

export const eventosSaida = ledger.table(
  "outbox_events",
  {
    eventId: uuid("event_id").primaryKey().defaultRandom(),
    accountHash: text("account_hash").notNull(),
    txId: uuid("tx_id").notNull(),
    eventType: text("event_type").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextRetryAt: instante("next_retry_at").notNull().defaultNow(),
    publishedAt: instante("published_at"),
    lastError: text("last_error"),
    createdAt: instante("created_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "fk_outbox_tx_same_account",
      columns: [t.accountHash, t.txId],
      foreignColumns: [transacoes.accountHash, transacoes.txId],
    }),
    index("idx_outbox_pending").on(t.nextRetryAt).where(sql`${t.status} = 'pending'`),
    check("outbox_events_status_check", sql`${t.status} in ('pending', 'published', 'dead_letter')`),
    check("outbox_events_attempts_check", sql`${t.attempts} >= 0`),
  ],
)

export const acoesAuditadas = audit.table(
  "agent_action_log",
  {
    logId: uuid("log_id").primaryKey().defaultRandom(),
    accountHash: text("account_hash").notNull().references(() => contas.accountHash),
    txId: uuid("tx_id"),
    correlationId: uuid("correlation_id").notNull(),
    actionName: text("action_name").notNull(),
    outcome: text("outcome").notNull(),
    idempotencyKey: text("idempotency_key"),
    requestHash: text("request_hash"),
    // Sem dado pessoal nem segredo.
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: instante("created_at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "fk_audit_tx_same_account",
      columns: [t.accountHash, t.txId],
      foreignColumns: [transacoes.accountHash, transacoes.txId],
    }),
    index("idx_audit_account_created").on(t.accountHash, t.createdAt.desc().nullsFirst()),
    check(
      "agent_action_log_outcome_check",
      sql`${t.outcome} in ('executed', 'replayed', 'dedup_blocked', 'conflict_mismatch', 'paused_hitl', 'denied', 'error')`,
    ),
    check("agent_action_log_request_hash_check", hex64(t.requestHash)),
  ],
)
