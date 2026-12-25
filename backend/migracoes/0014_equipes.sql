CREATE TABLE "equipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome_envelope" "bytea" NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"encerrada_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "equipe_pessoas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"equipe_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"papel" text NOT NULL,
	"perfil_envelope" "bytea",
	"entrada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"saida_em" timestamp with time zone,
	CONSTRAINT "equipe_pessoas_papel_check" CHECK ("papel" in ('representante', 'integrante'))
);
--> statement-breakpoint
ALTER TABLE "equipe_pessoas" ADD CONSTRAINT "equipe_pessoas_equipe_id_equipes_id_fk" FOREIGN KEY ("equipe_id") REFERENCES "public"."equipes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "equipe_pessoas" ADD CONSTRAINT "equipe_pessoas_usuario_id_users_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "equipe_pessoas_ativa_idx" ON "equipe_pessoas" ("usuario_id") WHERE "saida_em" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "equipe_pessoas_representante_idx" ON "equipe_pessoas" ("equipe_id") WHERE "saida_em" is null and "papel" = 'representante';
--> statement-breakpoint
CREATE TABLE "equipe_passagens" (
	"participacao_id" uuid NOT NULL,
	"origem_entity_id" uuid NOT NULL,
	"destino_entity_id" uuid PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "equipe_passagens" ADD CONSTRAINT "equipe_passagens_participacao_id_equipe_pessoas_id_fk" FOREIGN KEY ("participacao_id") REFERENCES "public"."equipe_pessoas"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "equipe_passagens" ADD CONSTRAINT "equipe_passagens_origem_entity_id_entity_registry_entity_id_fk" FOREIGN KEY ("origem_entity_id") REFERENCES "entities"."entity_registry"("entity_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "equipe_passagens" ADD CONSTRAINT "equipe_passagens_destino_entity_id_entity_registry_entity_id_fk" FOREIGN KEY ("destino_entity_id") REFERENCES "entities"."entity_registry"("entity_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "convites" ADD COLUMN "equipe_id" uuid;
--> statement-breakpoint
ALTER TABLE "convites" ADD CONSTRAINT "convites_equipe_id_equipes_id_fk" FOREIGN KEY ("equipe_id") REFERENCES "public"."equipes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "convites" ADD CONSTRAINT "convites_equipe_id_check" CHECK (("tipo" = 'equipe') = ("equipe_id" is not null));
--> statement-breakpoint
DROP INDEX "convites_aberto_idx";
--> statement-breakpoint
CREATE UNIQUE INDEX "convites_aberto_idx" ON "convites" ("email", "tipo", "equipe_id") NULLS NOT DISTINCT WHERE "aceito_em" is null and "cancelado_em" is null;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.equipes, public.equipe_pessoas, public.equipe_passagens TO criarce_app;
--> statement-breakpoint
-- Só identificadores: a gravação confere, com este papel, se a participação mudou.
GRANT SELECT (id, usuario_id, equipe_id, saida_em) ON public.equipe_pessoas TO app_agent_rw;
--> statement-breakpoint
GRANT SELECT ON public.equipe_passagens TO app_agent_rw;
