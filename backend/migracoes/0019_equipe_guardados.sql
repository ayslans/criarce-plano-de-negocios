-- O documento que a pessoa já tinha ao entrar em uma equipe que tem outro do mesmo tipo: fica na conta dela, sem cópia.
CREATE TABLE "equipe_guardados" (
	"participacao_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	CONSTRAINT "equipe_guardados_pkey" PRIMARY KEY("participacao_id","entity_id")
);
--> statement-breakpoint
ALTER TABLE "equipe_guardados" ADD CONSTRAINT "equipe_guardados_participacao_id_equipe_pessoas_id_fk" FOREIGN KEY ("participacao_id") REFERENCES "public"."equipe_pessoas"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "equipe_guardados" ADD CONSTRAINT "equipe_guardados_entity_id_entity_registry_entity_id_fk" FOREIGN KEY ("entity_id") REFERENCES "entities"."entity_registry"("entity_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
GRANT SELECT, INSERT ON public.equipe_guardados TO criarce_app;
--> statement-breakpoint
-- A saída reativa o documento com este papel, como o de `equipe_passagens`.
GRANT SELECT ON public.equipe_guardados TO app_agent_rw;
