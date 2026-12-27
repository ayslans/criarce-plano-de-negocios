CREATE TABLE "plano_avaliacoes" (
	"plano_id" text NOT NULL,
	"bloco" text NOT NULL,
	"nota" text NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plano_avaliacoes_plano_id_bloco_pk" PRIMARY KEY("plano_id","bloco"),
	CONSTRAINT "plano_avaliacoes_nota_check" CHECK ("plano_avaliacoes"."nota" in ('Regular','Bom','Ótimo'))
);
--> statement-breakpoint
CREATE TABLE "plano_secoes" (
	"plano_id" text NOT NULL,
	"secao" text NOT NULL,
	"dados" jsonb NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plano_secoes_plano_id_secao_pk" PRIMARY KEY("plano_id","secao"),
	CONSTRAINT "plano_secoes_secao_check" CHECK ("plano_secoes"."secao" in ('capa','sumario','mercado','fofa','marketing','operacional','financeiro','parecer'))
);
--> statement-breakpoint
CREATE TABLE "planos" (
	"id" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"empresa" text DEFAULT '' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"versao_schema" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "planos_id_check" CHECK ("planos"."id" ~ '^[a-zA-Z0-9_-]+$')
);
--> statement-breakpoint
ALTER TABLE "plano_avaliacoes" ADD CONSTRAINT "plano_avaliacoes_plano_id_planos_id_fk" FOREIGN KEY ("plano_id") REFERENCES "public"."planos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plano_secoes" ADD CONSTRAINT "plano_secoes_plano_id_planos_id_fk" FOREIGN KEY ("plano_id") REFERENCES "public"."planos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planos_atualizado_em_idx" ON "planos" USING btree ("atualizado_em" DESC NULLS LAST);