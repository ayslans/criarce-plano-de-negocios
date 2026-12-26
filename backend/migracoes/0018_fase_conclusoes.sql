CREATE TABLE "fase_conclusoes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"equipe_id" uuid NOT NULL,
	"fase" smallint NOT NULL,
	"concluida_por" uuid NOT NULL,
	"concluida_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"desfeita_por" uuid,
	"desfeita_em" timestamp with time zone,
	-- As fases 2 e 5 são concluídas pelo aceite do documento de cada uma.
	CONSTRAINT "fase_conclusoes_fase_check" CHECK ("fase" between 1 and 11 and "fase" not in (2, 5))
);
--> statement-breakpoint
ALTER TABLE "fase_conclusoes" ADD CONSTRAINT "fase_conclusoes_equipe_id_equipes_id_fk" FOREIGN KEY ("equipe_id") REFERENCES "public"."equipes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "fase_conclusoes" ADD CONSTRAINT "fase_conclusoes_concluida_por_users_id_fk" FOREIGN KEY ("concluida_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "fase_conclusoes" ADD CONSTRAINT "fase_conclusoes_desfeita_por_users_id_fk" FOREIGN KEY ("desfeita_por") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "fase_conclusoes_ativa_idx" ON "fase_conclusoes" ("equipe_id", "fase") WHERE "desfeita_em" is null;
--> statement-breakpoint
-- Como em `vinculos`: uma conclusão desfeita não volta a valer nem muda.
CREATE TRIGGER trg_fase_conclusoes_desfeita BEFORE UPDATE ON public.fase_conclusoes
  FOR EACH ROW WHEN (OLD.desfeita_em IS NOT NULL) EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (desfeita_por, desfeita_em) ON public.fase_conclusoes TO criarce_app;
