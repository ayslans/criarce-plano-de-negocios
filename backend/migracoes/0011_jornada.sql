CREATE TABLE "entities"."jornadas" (
	"account_hash" text PRIMARY KEY NOT NULL,
	"pii_envelope" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "entities"."jornadas" ADD CONSTRAINT "jornadas_account_hash_accounts_account_hash_fk" FOREIGN KEY ("account_hash") REFERENCES "security"."accounts"("account_hash") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER trg_jornadas_updated_at
  BEFORE UPDATE ON entities.jornadas
  FOR EACH ROW EXECUTE FUNCTION security.touch_updated_at();
--> statement-breakpoint
ALTER TABLE entities.jornadas ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE entities.jornadas FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY pol_select_account ON entities.jornadas
  FOR SELECT TO app_agent_rw
  USING (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_insert_account ON entities.jornadas
  FOR INSERT TO app_agent_rw
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_update_jornadas ON entities.jornadas
  FOR UPDATE TO app_agent_rw
  USING (account_hash = security.current_account_hash())
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (pii_envelope) ON entities.jornadas TO app_agent_rw;
