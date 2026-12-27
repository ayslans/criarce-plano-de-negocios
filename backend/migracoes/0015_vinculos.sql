CREATE TABLE "vinculos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"mentor_id" uuid NOT NULL,
	"equipe_id" uuid NOT NULL,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"encerrado_por" uuid,
	"encerrado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "vinculos" ADD CONSTRAINT "vinculos_mentor_id_users_id_fk" FOREIGN KEY ("mentor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "vinculos" ADD CONSTRAINT "vinculos_equipe_id_equipes_id_fk" FOREIGN KEY ("equipe_id") REFERENCES "public"."equipes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "vinculos" ADD CONSTRAINT "vinculos_criado_por_users_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "vinculos" ADD CONSTRAINT "vinculos_encerrado_por_users_id_fk" FOREIGN KEY ("encerrado_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "vinculos_ativo_idx" ON "vinculos" ("equipe_id") WHERE "encerrado_em" is null;
--> statement-breakpoint
-- A permissão abaixo aceitaria `encerrado_em = null`: um vínculo encerrado não reabre nem muda.
CREATE TRIGGER trg_vinculos_encerrado BEFORE UPDATE ON public.vinculos
  FOR EACH ROW WHEN (OLD.encerrado_em IS NOT NULL) EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
-- Depois de criado, um vínculo só pode ser encerrado: o mentor e a equipe não mudam, e a linha não se apaga.
GRANT SELECT, INSERT, UPDATE (encerrado_por, encerrado_em) ON public.vinculos TO criarce_app;
