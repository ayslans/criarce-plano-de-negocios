CREATE TABLE "entities"."documento_envios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ordem" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
	"account_hash" text NOT NULL,
	"equipe_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"versao" integer NOT NULL,
	"natural_key_hash" text NOT NULL,
	"enviado_por" uuid NOT NULL,
	"enviado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "documento_envios_conta_id_key" UNIQUE ("account_hash", "id"),
	CONSTRAINT "documento_envios_tipo_check" CHECK ("tipo" ~ '^[a-z]+$')
);
--> statement-breakpoint
-- `equipe_id` não referencia `equipes`: a chave travaria a linha da equipe depois das do vínculo e do plano, fora da
-- ordem descrita em `seguranca/conta.py`.
ALTER TABLE "entities"."documento_envios" ADD CONSTRAINT "documento_envios_versao_fk" FOREIGN KEY ("account_hash", "entity_id", "versao") REFERENCES "entities"."entity_versions"("account_hash", "entity_id", "version") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "entities"."documento_envios" ADD CONSTRAINT "documento_envios_enviado_por_users_id_fk" FOREIGN KEY ("enviado_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "documento_envios_ultimo_idx" ON "entities"."documento_envios" ("account_hash", "tipo", "ordem");
--> statement-breakpoint
CREATE TABLE "entities"."pareceres" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ordem" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
	"account_hash" text NOT NULL,
	"envio_id" uuid NOT NULL,
	"resultado" text NOT NULL,
	"prazo" date,
	"mentor_id" uuid NOT NULL,
	"registrado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"envelope" "bytea" NOT NULL,
	CONSTRAINT "pareceres_resultado_check" CHECK ("resultado" in ('aceito', 'ajustes')),
	CONSTRAINT "pareceres_prazo_check" CHECK (("resultado" = 'ajustes') = ("prazo" is not null))
);
--> statement-breakpoint
ALTER TABLE "entities"."pareceres" ADD CONSTRAINT "pareceres_envio_fk" FOREIGN KEY ("account_hash", "envio_id") REFERENCES "entities"."documento_envios"("account_hash", "id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "entities"."pareceres" ADD CONSTRAINT "pareceres_mentor_id_users_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "pareceres_ultimo_idx" ON "entities"."pareceres" ("account_hash", "envio_id", "ordem");
--> statement-breakpoint
CREATE TRIGGER trg_documento_envios_append_only
  BEFORE UPDATE OR DELETE ON entities.documento_envios
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
CREATE TRIGGER trg_pareceres_append_only
  BEFORE UPDATE OR DELETE ON entities.pareceres
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
ALTER TABLE entities.documento_envios ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE entities.documento_envios FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE entities.pareceres ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE entities.pareceres FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY pol_select_account ON entities.documento_envios
  FOR SELECT TO app_agent_rw
  USING (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_insert_account ON entities.documento_envios
  FOR INSERT TO app_agent_rw
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_select_account ON entities.pareceres
  FOR SELECT TO app_agent_rw
  USING (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_insert_account ON entities.pareceres
  FOR INSERT TO app_agent_rw
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
GRANT SELECT, INSERT ON entities.documento_envios, entities.pareceres TO app_agent_rw;
