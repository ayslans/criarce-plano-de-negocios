CREATE TABLE "codigos_login" (
	"email" varchar(255) PRIMARY KEY NOT NULL,
	"codigo_hash" text NOT NULL,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"enviado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"envios" integer DEFAULT 1 NOT NULL,
	"janela_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON public.codigos_login TO criarce_app;
