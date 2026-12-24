CREATE TABLE "consentimentos_ia" (
	"usuario_id" uuid PRIMARY KEY NOT NULL,
	"versao" integer NOT NULL,
	"aceito_em" timestamp with time zone DEFAULT now() NOT NULL,
	"revogado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "consentimentos_ia" ADD CONSTRAINT "consentimentos_ia_usuario_id_users_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE "sugestoes_ia" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
	"usuario_id" uuid NOT NULL,
	"bloco" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sugestoes_ia" ADD CONSTRAINT "sugestoes_ia_usuario_id_users_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "sugestoes_ia_usuario_id_criado_em_idx" ON "sugestoes_ia" ("usuario_id", "criado_em");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.consentimentos_ia TO criarce_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON public.sugestoes_ia TO criarce_app;
