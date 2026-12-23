CREATE TABLE "senhas_login" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"senha_hash" text NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"janela_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "senhas_login" ADD CONSTRAINT "senhas_login_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.senhas_login TO criarce_app;
