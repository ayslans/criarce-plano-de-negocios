CREATE SCHEMA "audit";
--> statement-breakpoint
CREATE SCHEMA "entities";
--> statement-breakpoint
CREATE SCHEMA "idempotency";
--> statement-breakpoint
CREATE SCHEMA "ledger";
--> statement-breakpoint
CREATE SCHEMA "security";
--> statement-breakpoint
CREATE TABLE "audit"."agent_action_log" (
	"log_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_hash" text NOT NULL,
	"tx_id" uuid,
	"correlation_id" uuid NOT NULL,
	"action_name" text NOT NULL,
	"outcome" text NOT NULL,
	"idempotency_key" text,
	"request_hash" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_action_log_outcome_check" CHECK ("audit"."agent_action_log"."outcome" in ('executed', 'replayed', 'dedup_blocked', 'conflict_mismatch', 'paused_hitl', 'denied', 'error')),
	CONSTRAINT "agent_action_log_request_hash_check" CHECK ("audit"."agent_action_log"."request_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "entities"."entity_aliases" (
	"account_hash" text NOT NULL,
	"entity_type" text NOT NULL,
	"alias_natural_key_hash" text NOT NULL,
	"canonical_entity_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entity_aliases_pkey" PRIMARY KEY("account_hash","entity_type","alias_natural_key_hash"),
	CONSTRAINT "entity_aliases_alias_natural_key_hash_check" CHECK ("entities"."entity_aliases"."alias_natural_key_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "entities"."dedup_candidates" (
	"candidate_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_hash" text NOT NULL,
	"entity_type" text NOT NULL,
	"primary_entity_id" uuid NOT NULL,
	"secondary_entity_id" uuid NOT NULL,
	"match_score" numeric(5, 4) NOT NULL,
	"match_rule" text NOT NULL,
	"resolution_status" text DEFAULT 'pending_review' NOT NULL,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dedup_candidates_match_score_check" CHECK ("entities"."dedup_candidates"."match_score" between 0 and 1),
	CONSTRAINT "dedup_candidates_resolution_status_check" CHECK ("entities"."dedup_candidates"."resolution_status" in ('pending_review', 'merged', 'distinct', 'dismissed')),
	CONSTRAINT "dedup_candidates_check" CHECK ("entities"."dedup_candidates"."primary_entity_id" <> "entities"."dedup_candidates"."secondary_entity_id")
);
--> statement-breakpoint
CREATE TABLE "security"."chave_mestra" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"impressao" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "chave_mestra_id_check" CHECK ("security"."chave_mestra"."id"),
	CONSTRAINT "chave_mestra_impressao_check" CHECK ("security"."chave_mestra"."impressao" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "idempotency"."keys" (
	"account_hash" text NOT NULL,
	"operation" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"state" text NOT NULL,
	"response_status" integer,
	"response_body" jsonb,
	"tx_id" uuid,
	"attempt_count" integer DEFAULT 1 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	CONSTRAINT "keys_pkey" PRIMARY KEY("account_hash","operation","idempotency_key"),
	CONSTRAINT "keys_operation_check" CHECK (char_length("idempotency"."keys"."operation") between 2 and 96),
	CONSTRAINT "keys_idempotency_key_check" CHECK ("idempotency"."keys"."idempotency_key" ~ '^[A-Za-z0-9:_-]{16,128}$'),
	CONSTRAINT "keys_request_hash_check" CHECK ("idempotency"."keys"."request_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "keys_state_check" CHECK ("idempotency"."keys"."state" in ('processing', 'awaiting_approval', 'succeeded', 'failed_retryable', 'failed_terminal')),
	CONSTRAINT "keys_attempt_count_check" CHECK ("idempotency"."keys"."attempt_count" >= 1),
	CONSTRAINT "chk_idemp_success_response" CHECK ("idempotency"."keys"."state" <> 'succeeded' or "idempotency"."keys"."response_status" is not null)
);
--> statement-breakpoint
CREATE TABLE "security"."accounts" (
	"account_hash" text PRIMARY KEY NOT NULL,
	"external_subject_ref" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"kms_key_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_external_subject_ref_unique" UNIQUE("external_subject_ref"),
	CONSTRAINT "accounts_account_hash_check" CHECK ("security"."accounts"."account_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "accounts_status_check" CHECK ("security"."accounts"."status" in ('active', 'suspended', 'anonymized'))
);
--> statement-breakpoint
CREATE TABLE "entities"."entity_registry" (
	"entity_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_hash" text NOT NULL,
	"entity_type" text NOT NULL,
	"natural_key_hash" text NOT NULL,
	"canonical_fingerprint" text NOT NULL,
	"payload_jsonb" jsonb NOT NULL,
	"pii_envelope" "bytea",
	"current_version" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"superseded_by_entity_id" uuid,
	"tombstone_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_entity_account_id" UNIQUE("account_hash","entity_id"),
	CONSTRAINT "entity_registry_entity_type_check" CHECK (char_length("entities"."entity_registry"."entity_type") between 2 and 64),
	CONSTRAINT "entity_registry_natural_key_hash_check" CHECK ("entities"."entity_registry"."natural_key_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "entity_registry_canonical_fingerprint_check" CHECK ("entities"."entity_registry"."canonical_fingerprint" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "entity_registry_current_version_check" CHECK ("entities"."entity_registry"."current_version" >= 1),
	CONSTRAINT "entity_registry_status_check" CHECK ("entities"."entity_registry"."status" in ('active', 'superseded', 'tombstoned', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "ledger"."outbox_events" (
	"event_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_hash" text NOT NULL,
	"tx_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "outbox_events_status_check" CHECK ("ledger"."outbox_events"."status" in ('pending', 'published', 'dead_letter')),
	CONSTRAINT "outbox_events_attempts_check" CHECK ("ledger"."outbox_events"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ledger"."transactions" (
	"tx_id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_hash" text NOT NULL,
	"operation" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"request_hash" text NOT NULL,
	"entity_id" uuid,
	"correlation_id" uuid NOT NULL,
	"causation_id" uuid,
	"actor_type" text NOT NULL,
	"actor_id" text NOT NULL,
	"status" text NOT NULL,
	"supersedes_tx_id" uuid,
	"payload_delta" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"before_state_hash" text,
	"after_state_hash" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_tx_account_id" UNIQUE("account_hash","tx_id"),
	CONSTRAINT "uq_tx_idempotency" UNIQUE("account_hash","operation","idempotency_key"),
	CONSTRAINT "transactions_request_hash_check" CHECK ("ledger"."transactions"."request_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "transactions_actor_type_check" CHECK ("ledger"."transactions"."actor_type" in ('user', 'agent_afk', 'system')),
	CONSTRAINT "transactions_status_check" CHECK ("ledger"."transactions"."status" in ('committed', 'compensated', 'rejected', 'pending_approval')),
	CONSTRAINT "transactions_before_state_hash_check" CHECK ("ledger"."transactions"."before_state_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "transactions_after_state_hash_check" CHECK ("ledger"."transactions"."after_state_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "entities"."entity_versions" (
	"account_hash" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"canonical_fingerprint" text NOT NULL,
	"payload_jsonb" jsonb NOT NULL,
	"pii_envelope" "bytea",
	"status_at_version" text NOT NULL,
	"created_by_actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entity_versions_pkey" PRIMARY KEY("account_hash","entity_id","version"),
	CONSTRAINT "entity_versions_version_check" CHECK ("entities"."entity_versions"."version" >= 1),
	CONSTRAINT "entity_versions_canonical_fingerprint_check" CHECK ("entities"."entity_versions"."canonical_fingerprint" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
ALTER TABLE "audit"."agent_action_log" ADD CONSTRAINT "agent_action_log_account_hash_accounts_account_hash_fk" FOREIGN KEY ("account_hash") REFERENCES "security"."accounts"("account_hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit"."agent_action_log" ADD CONSTRAINT "fk_audit_tx_same_account" FOREIGN KEY ("account_hash","tx_id") REFERENCES "ledger"."transactions"("account_hash","tx_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities"."entity_aliases" ADD CONSTRAINT "fk_alias_entity_same_account" FOREIGN KEY ("account_hash","canonical_entity_id") REFERENCES "entities"."entity_registry"("account_hash","entity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities"."dedup_candidates" ADD CONSTRAINT "fk_dedup_primary_same_account" FOREIGN KEY ("account_hash","primary_entity_id") REFERENCES "entities"."entity_registry"("account_hash","entity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities"."dedup_candidates" ADD CONSTRAINT "fk_dedup_secondary_same_account" FOREIGN KEY ("account_hash","secondary_entity_id") REFERENCES "entities"."entity_registry"("account_hash","entity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency"."keys" ADD CONSTRAINT "keys_account_hash_accounts_account_hash_fk" FOREIGN KEY ("account_hash") REFERENCES "security"."accounts"("account_hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities"."entity_registry" ADD CONSTRAINT "entity_registry_account_hash_accounts_account_hash_fk" FOREIGN KEY ("account_hash") REFERENCES "security"."accounts"("account_hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities"."entity_registry" ADD CONSTRAINT "fk_entity_superseded_same_account" FOREIGN KEY ("account_hash","superseded_by_entity_id") REFERENCES "entities"."entity_registry"("account_hash","entity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."outbox_events" ADD CONSTRAINT "fk_outbox_tx_same_account" FOREIGN KEY ("account_hash","tx_id") REFERENCES "ledger"."transactions"("account_hash","tx_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."transactions" ADD CONSTRAINT "transactions_account_hash_accounts_account_hash_fk" FOREIGN KEY ("account_hash") REFERENCES "security"."accounts"("account_hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."transactions" ADD CONSTRAINT "fk_tx_idempotency_key" FOREIGN KEY ("account_hash","operation","idempotency_key") REFERENCES "idempotency"."keys"("account_hash","operation","idempotency_key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."transactions" ADD CONSTRAINT "fk_tx_entity_same_account" FOREIGN KEY ("account_hash","entity_id") REFERENCES "entities"."entity_registry"("account_hash","entity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger"."transactions" ADD CONSTRAINT "fk_tx_supersedes_same_account" FOREIGN KEY ("account_hash","supersedes_tx_id") REFERENCES "ledger"."transactions"("account_hash","tx_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities"."entity_versions" ADD CONSTRAINT "fk_version_entity_same_account" FOREIGN KEY ("account_hash","entity_id") REFERENCES "entities"."entity_registry"("account_hash","entity_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_audit_account_created" ON "audit"."agent_action_log" USING btree ("account_hash","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_dedup_pair_pending" ON "entities"."dedup_candidates" USING btree ("account_hash",least("primary_entity_id", "secondary_entity_id"),greatest("primary_entity_id", "secondary_entity_id")) WHERE "entities"."dedup_candidates"."resolution_status" = 'pending_review';--> statement-breakpoint
CREATE INDEX "idx_idemp_stale_processing" ON "idempotency"."keys" USING btree ("locked_until") WHERE "idempotency"."keys"."state" = 'processing';--> statement-breakpoint
CREATE UNIQUE INDEX "uq_entity_active_natural_key" ON "entities"."entity_registry" USING btree ("account_hash","entity_type","natural_key_hash") WHERE "entities"."entity_registry"."status" = 'active';--> statement-breakpoint
CREATE INDEX "idx_entity_fingerprint" ON "entities"."entity_registry" USING btree ("account_hash","entity_type","canonical_fingerprint");--> statement-breakpoint
CREATE INDEX "idx_outbox_pending" ON "ledger"."outbox_events" USING btree ("next_retry_at") WHERE "ledger"."outbox_events"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "idx_tx_account_created" ON "ledger"."transactions" USING btree ("account_hash","created_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "idx_tx_correlation" ON "ledger"."transactions" USING btree ("account_hash","correlation_id");