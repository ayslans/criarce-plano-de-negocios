-- Seções 3.2, 4.2 e 4.3 de docs/superpowers/specs/2026-12-22-politica-idempotencia.md.
CREATE FUNCTION security.current_account_hash()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
  SELECT NULLIF(current_setting('app.account_hash', true), '');
$$;
--> statement-breakpoint
CREATE FUNCTION security.block_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'Operação % proibida na tabela append-only %.%', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;
--> statement-breakpoint
CREATE FUNCTION security.enforce_entity_invariants()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  IF NEW.account_hash <> OLD.account_hash
     OR NEW.entity_id <> OLD.entity_id
     OR NEW.entity_type <> OLD.entity_type
     OR NEW.natural_key_hash <> OLD.natural_key_hash
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Campos imutáveis de entidade não podem ser alterados'
      USING ERRCODE = '42501';
  END IF;

  -- Remoção é final: um estado intermediário (archived, superseded) permitiria voltar a active.
  IF OLD.status = 'tombstoned' AND NEW.status <> 'tombstoned' THEN
    RAISE EXCEPTION 'Entidade em tombstone não pode mudar de estado'
      USING ERRCODE = '22023';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE FUNCTION security.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON security.accounts
  FOR EACH ROW EXECUTE FUNCTION security.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_entity_invariants
  BEFORE UPDATE ON entities.entity_registry
  FOR EACH ROW EXECUTE FUNCTION security.enforce_entity_invariants();
--> statement-breakpoint
CREATE TRIGGER trg_entity_versions_append_only
  BEFORE UPDATE OR DELETE ON entities.entity_versions
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
CREATE TRIGGER trg_entity_aliases_append_only
  BEFORE UPDATE OR DELETE ON entities.entity_aliases
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
CREATE TRIGGER trg_idemp_updated_at
  BEFORE UPDATE ON idempotency.keys
  FOR EACH ROW EXECUTE FUNCTION security.touch_updated_at();
--> statement-breakpoint
CREATE TRIGGER trg_transactions_append_only
  BEFORE UPDATE OR DELETE ON ledger.transactions
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
CREATE TRIGGER trg_audit_append_only
  BEFORE UPDATE OR DELETE ON audit.agent_action_log
  FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
--> statement-breakpoint
REVOKE ALL ON SCHEMA security, entities, idempotency, ledger, audit FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA security, entities, idempotency, ledger, audit FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA security FROM PUBLIC;
--> statement-breakpoint
-- Papéis são do cluster: outro banco pode já tê-los criado.
DO $$
DECLARE
  papel text;
BEGIN
  FOREACH papel IN ARRAY ARRAY['app_agent_rw', 'app_provisioning_rw', 'app_outbox_worker', 'criarce_app'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('CREATE ROLE %I', papel);
    END IF;
  END LOOP;
END;
$$;
--> statement-breakpoint
-- Os atributos valem também para papéis que já existiam; a senha, se houver, não muda.
ALTER ROLE app_agent_rw NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
--> statement-breakpoint
ALTER ROLE app_provisioning_rw NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
--> statement-breakpoint
ALTER ROLE app_outbox_worker NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS NOREPLICATION;
--> statement-breakpoint
ALTER ROLE criarce_app LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
--> statement-breakpoint
GRANT USAGE ON SCHEMA security, entities, idempotency, ledger, audit TO app_agent_rw;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.current_account_hash() TO app_agent_rw;
--> statement-breakpoint
GRANT SELECT ON security.accounts, security.chave_mestra TO app_agent_rw;
--> statement-breakpoint
GRANT SELECT, INSERT ON
  entities.entity_registry,
  entities.entity_versions,
  entities.entity_aliases,
  entities.dedup_candidates,
  idempotency.keys,
  ledger.transactions,
  ledger.outbox_events,
  audit.agent_action_log
TO app_agent_rw;
--> statement-breakpoint
GRANT UPDATE (
  canonical_fingerprint,
  payload_jsonb,
  pii_envelope,
  current_version,
  status,
  superseded_by_entity_id,
  tombstone_reason,
  updated_at
) ON entities.entity_registry TO app_agent_rw;
--> statement-breakpoint
GRANT UPDATE (resolution_status, resolved_by, resolved_at) ON entities.dedup_candidates TO app_agent_rw;
--> statement-breakpoint
GRANT UPDATE (
  state,
  response_status,
  response_body,
  tx_id,
  attempt_count,
  locked_until,
  last_error_code,
  updated_at
) ON idempotency.keys TO app_agent_rw;
--> statement-breakpoint
GRANT USAGE ON SCHEMA ledger TO app_outbox_worker;
--> statement-breakpoint
GRANT SELECT ON ledger.outbox_events TO app_outbox_worker;
--> statement-breakpoint
GRANT UPDATE (status, attempts, next_retry_at, published_at, last_error) ON ledger.outbox_events TO app_outbox_worker;
--> statement-breakpoint
GRANT USAGE ON SCHEMA security TO app_provisioning_rw;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION security.current_account_hash() TO app_provisioning_rw;
--> statement-breakpoint
GRANT SELECT, INSERT ON security.accounts TO app_provisioning_rw;
--> statement-breakpoint
GRANT UPDATE (status, kms_key_ref, updated_at) ON security.accounts TO app_provisioning_rw;
--> statement-breakpoint
-- Explícito para corrigir uma associação anterior que herde: o app só alcança os papéis com SET ROLE.
GRANT app_agent_rw, app_provisioning_rw TO criarce_app WITH INHERIT FALSE, SET TRUE;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON public.users, public.oauth_accounts, public.sessoes TO criarce_app;
--> statement-breakpoint
GRANT SELECT ON public.startups_portfolio TO criarce_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA security TO criarce_app;
--> statement-breakpoint
GRANT SELECT ON security.chave_mestra TO criarce_app;
--> statement-breakpoint
DO $$
DECLARE
  tbl text;
  target_tables text[] := ARRAY[
    'security.accounts',
    'entities.entity_registry',
    'entities.entity_versions',
    'entities.entity_aliases',
    'entities.dedup_candidates',
    'idempotency.keys',
    'ledger.transactions',
    'ledger.outbox_events',
    'audit.agent_action_log'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format(
      'CREATE POLICY pol_select_account ON %s FOR SELECT TO app_agent_rw USING (account_hash = security.current_account_hash())',
      tbl
    );
    IF tbl <> 'security.accounts' THEN
      EXECUTE format(
        'CREATE POLICY pol_insert_account ON %s FOR INSERT TO app_agent_rw WITH CHECK (account_hash = security.current_account_hash())',
        tbl
      );
    END IF;
  END LOOP;
END;
$$;
--> statement-breakpoint
CREATE POLICY pol_update_entity_registry ON entities.entity_registry
  FOR UPDATE TO app_agent_rw
  USING (account_hash = security.current_account_hash())
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_update_dedup_candidates ON entities.dedup_candidates
  FOR UPDATE TO app_agent_rw
  USING (account_hash = security.current_account_hash())
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_update_idempotency_keys ON idempotency.keys
  FOR UPDATE TO app_agent_rw
  USING (account_hash = security.current_account_hash())
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_provisioning_select ON security.accounts
  FOR SELECT TO app_provisioning_rw
  USING (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_provisioning_insert ON security.accounts
  FOR INSERT TO app_provisioning_rw
  WITH CHECK (account_hash = security.current_account_hash());
--> statement-breakpoint
CREATE POLICY pol_provisioning_update ON security.accounts
  FOR UPDATE TO app_provisioning_rw
  USING (account_hash = security.current_account_hash())
  WITH CHECK (account_hash = security.current_account_hash());
