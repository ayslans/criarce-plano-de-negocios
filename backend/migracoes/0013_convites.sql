CREATE TABLE "convites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255),
	"tipo" text NOT NULL,
	"token_hash" text NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"enviado_em" timestamp with time zone,
	"envios" integer DEFAULT 1 NOT NULL,
	"janela_em" timestamp with time zone DEFAULT now() NOT NULL,
	"aceito_por" uuid,
	"aceito_em" timestamp with time zone,
	"cancelado_em" timestamp with time zone,
	CONSTRAINT "convites_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "convites_tipo_check" CHECK ("tipo" in ('mentor', 'equipe'))
);
--> statement-breakpoint
ALTER TABLE "convites" ADD CONSTRAINT "convites_criado_por_users_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "convites" ADD CONSTRAINT "convites_aceito_por_users_id_fk" FOREIGN KEY ("aceito_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "convites_aberto_idx" ON "convites" ("email", "tipo") WHERE "aceito_em" is null and "cancelado_em" is null;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.convites TO criarce_app;
