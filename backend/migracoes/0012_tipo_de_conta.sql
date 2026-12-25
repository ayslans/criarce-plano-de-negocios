ALTER TABLE "users" ADD COLUMN "tipo" text DEFAULT 'startup' NOT NULL;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tipo_check" CHECK ("tipo" in ('startup', 'mentor', 'criarce'));
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "acesso_encerrado_em" timestamp with time zone;
