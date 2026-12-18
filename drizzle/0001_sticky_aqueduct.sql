CREATE TABLE "startups_portfolio" (
	"arquivo" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"segmento" text NOT NULL,
	"descricao" text NOT NULL,
	"ordem" integer NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "startups_portfolio_arquivo_check" CHECK ("startups_portfolio"."arquivo" ~ '^[a-z0-9-]+\.webp$')
);
