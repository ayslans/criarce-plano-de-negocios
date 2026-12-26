-- Seção 6.3 de docs/superpowers/specs/2026-12-26-documentos-e-lista-de-compras.md: cada mudança da Lista de Compras é
-- uma versão completa, cifrada com a chave da equipe. A startup lê só as enviadas.
CREATE TABLE "entities"."lista_versoes" (
	"account_hash" text NOT NULL,
	"numero" integer NOT NULL,
	"equipe_id" uuid NOT NULL,
	"autor_id" uuid NOT NULL,
	"acao" text NOT NULL,
	"criada_em" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"envelope" "bytea" NOT NULL,
	CONSTRAINT "lista_versoes_pkey" PRIMARY KEY("account_hash","numero"),
	CONSTRAINT "lista_versoes_numero_check" CHECK ("numero" > 0),
	CONSTRAINT "lista_versoes_acao_check" CHECK ("acao" in ('itens', 'pedido', 'precos', 'oferta', 'envio'))
);
--> statement-breakpoint
-- `equipe_id` sem chave estrangeira, como em `documento_envios`.
ALTER TABLE "entities"."lista_versoes" ADD CONSTRAINT "lista_versoes_autor_id_users_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "lista_versoes_autor_idx" ON "entities"."lista_versoes" ("autor_id");
--> statement-breakpoint
CREATE TRIGGER trg_lista_versoes_append_only
  BEFORE UPDATE OR DELETE ON entities.lista_versoes
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
ALTER TABLE entities.lista_versoes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE entities.lista_versoes FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Este papel também inclui as versões do rascunho, e por isso a inclusão não usa `RETURNING`.
CREATE POLICY pol_select_account ON entities.lista_versoes
  FOR SELECT TO app_agent_rw
  USING (account_hash = security.current_account_hash() AND acao = 'envio');
--> statement-breakpoint
CREATE POLICY pol_insert_account ON entities.lista_versoes
  FOR INSERT TO app_agent_rw
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_select_mentor ON entities.lista_versoes
  FOR SELECT TO app_mentor_ro
  USING (
    account_hash = security.current_account_hash() AND EXISTS (
      SELECT FROM public.vinculos v
      WHERE v.equipe_id = lista_versoes.equipe_id
        AND v.mentor_id = security.current_mentor_id() AND v.encerrado_em IS NULL
    )
  );
--> statement-breakpoint
GRANT SELECT, INSERT ON entities.lista_versoes TO app_agent_rw;
--> statement-breakpoint
GRANT SELECT ON entities.lista_versoes TO app_mentor_ro;
--> statement-breakpoint
-- A chave de idempotência de uma pesquisa de preços: repetir o pedido não paga outra consulta.
ALTER TABLE "sugestoes_ia" ADD COLUMN "chave" text;
--> statement-breakpoint
CREATE UNIQUE INDEX "sugestoes_ia_chave_key" ON "sugestoes_ia" ("usuario_id", "chave") WHERE "chave" is not null;
