-- Seção 8 de docs/superpowers/specs/2026-12-24-envio-parecer-e-avanco.md: o mentor lê a versão enviada, e só ela.
-- Papéis são do cluster: outro banco pode já tê-lo criado.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_mentor_ro') THEN
    CREATE ROLE app_mentor_ro;
  END IF;
END;
$$;
--> statement-breakpoint
ALTER ROLE app_mentor_ro NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
--> statement-breakpoint
GRANT app_mentor_ro TO criarce_app WITH INHERIT FALSE, SET TRUE;
--> statement-breakpoint
CREATE FUNCTION security.current_mentor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT NULLIF(current_setting('app.mentor_id', true), '')::uuid;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION security.current_mentor_id() FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA security, entities TO app_mentor_ro;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.current_account_hash(), security.current_mentor_id() TO app_mentor_ro;
--> statement-breakpoint
GRANT SELECT ON entities.entity_versions, entities.documento_envios, entities.pareceres TO app_mentor_ro;
--> statement-breakpoint
GRANT SELECT (mentor_id, equipe_id, encerrado_em) ON public.vinculos TO app_mentor_ro;
--> statement-breakpoint
CREATE POLICY pol_select_mentor ON entities.documento_envios
  FOR SELECT TO app_mentor_ro
  USING (
    account_hash = security.current_account_hash() AND EXISTS (
      SELECT FROM public.vinculos v
      WHERE v.equipe_id = documento_envios.equipe_id
        AND v.mentor_id = security.current_mentor_id() AND v.encerrado_em IS NULL
    )
  );
--> statement-breakpoint
-- A subconsulta passa pela política acima: sem vínculo, não há envio.
CREATE POLICY pol_select_mentor ON entities.pareceres
  FOR SELECT TO app_mentor_ro
  USING (
    account_hash = security.current_account_hash() AND EXISTS (
      SELECT FROM entities.documento_envios e
      WHERE e.account_hash = pareceres.account_hash AND e.id = pareceres.envio_id
    )
  );
--> statement-breakpoint
-- A do último envio, enquanto não há ajustes pedidos depois dele.
CREATE POLICY pol_select_mentor ON entities.entity_versions
  FOR SELECT TO app_mentor_ro
  USING (
    account_hash = security.current_account_hash() AND EXISTS (
      SELECT FROM entities.documento_envios e
      WHERE e.account_hash = entity_versions.account_hash
        AND e.entity_id = entity_versions.entity_id AND e.versao = entity_versions.version
        AND NOT EXISTS (
          SELECT FROM entities.documento_envios d
          WHERE d.account_hash = e.account_hash AND d.tipo = e.tipo AND d.ordem > e.ordem
        )
        AND NOT EXISTS (
          SELECT FROM entities.pareceres p
          WHERE p.account_hash = e.account_hash AND p.envio_id = e.id AND p.resultado = 'ajustes'
        )
    )
  );
--> statement-breakpoint
-- A própria API lê a fila dos avisos. O papel só alcança "ledger"."outbox_events", que guarda identificadores.
GRANT app_outbox_worker TO criarce_app WITH INHERIT FALSE, SET TRUE;
