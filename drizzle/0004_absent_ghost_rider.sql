CREATE TABLE "plano_alteracoes" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "plano_alteracoes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"plano_id" text NOT NULL,
	"secao" text NOT NULL,
	"sessao_hash" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plano_alteracoes_secao_check" CHECK ("plano_alteracoes"."secao" in ('criacao','capa','sumario','mercado','fofa','marketing','operacional','financeiro','parecer','avaliacoes'))
);
--> statement-breakpoint
ALTER TABLE "plano_alteracoes" ADD CONSTRAINT "plano_alteracoes_plano_id_planos_id_fk" FOREIGN KEY ("plano_id") REFERENCES "public"."planos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plano_alteracoes" ADD CONSTRAINT "plano_alteracoes_sessao_hash_sessoes_token_hash_fk" FOREIGN KEY ("sessao_hash") REFERENCES "public"."sessoes"("token_hash") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "plano_alteracoes_plano_id_idx" ON "plano_alteracoes" USING btree ("plano_id","criado_em");--> statement-breakpoint
CREATE INDEX "plano_alteracoes_sessao_hash_idx" ON "plano_alteracoes" USING btree ("sessao_hash");