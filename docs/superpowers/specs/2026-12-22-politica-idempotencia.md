# Política de Idempotência, Persistência, Deduplicação e Isolamento por `account_hash`

> **Escopo:** Contrato normativo obrigatório para agentes autônomos (AFK/HITL), serviços de API e workers de background.  
> **Banco de referência:** PostgreSQL 15+ com Row-Level Security (RLS), schemas segregados e roles de menor privilégio.  
> **Versão:** 1.0

---

## 1. Objetivo e Invariantes Inegociáveis

Este documento define as regras que o agente e o backend **DEVEM** aplicar para preservar a idempotência desde a intenção do usuário até a confirmação no banco de dados.

1. **Uma intenção, no máximo um efeito persistido:** reenvios de rede, timeouts, retomadas de workers AFK ou chamadas duplicadas de ferramentas DEVEM convergir para o mesmo registro de resultado.
2. **Persistência integral de transações:** toda operação de escrita, tentativa rejeitada, compensação ou pausa para aprovação humana DEVE deixar rastro em `ledger.transactions` e/ou `audit.agent_action_log`.
3. **Nenhuma exclusão física de histórico:** entidades e transações são preservadas via append-only, versionamento, `tombstone` e aliases; `DELETE` e `TRUNCATE` são proibidos em runtime.
4. **Isolamento estrito por `account_hash`:** o acesso a qualquer registro operacional DEVE ficar restrito ao hash único da conta autenticada via RLS (`FORCE ROW LEVEL SECURITY`) e privilégios mínimos de role.
5. **Fail-closed:** na ausência de `app.account_hash` válido na transação do banco, toda leitura deve retornar zero linhas e toda escrita deve falhar.

---

## 2. Identificação Única e Normalização Canônica

O agente **NÃO DEVE** confiar em IDs crus enviados no prompt ou no corpo livre da requisição para escopo de segurança, nem em comparação textual bruta de JSON para deduplicação.

### 2.1 Identificadores obrigatórios

| Identificador | Tipo / Formato | Origem | Finalidade |
|---|---|---|---|
| `account_hash` | `CHAR(64)` hex (HMAC-SHA256) | Derivado no **servidor** via KMS/pepper a partir do `subject` autenticado | Chave primária lógica de isolamento, RLS e vínculo de privilégios |
| `idempotency_key` | `TEXT` (16–128 chars, `[A-Za-z0-9:_-]`) | Header `Idempotency-Key` (origem) ou derivado determinístico no workflow AFK | Identifica a intenção única dentro de `(account_hash, operation)` |
| `request_hash` | `CHAR(64)` hex (SHA-256) | Hash do payload canônico + `operation` + versão de schema | Detecta reuso indevido da mesma `idempotency_key` com conteúdo divergente |
| `natural_key_hash` | `CHAR(64)` hex (HMAC-SHA256) | Hash com pepper da chave natural normalizada da entidade (ex.: código externo, SKU, CNPJ) | Deduplicação determinística por conta sem expor dados pessoais em texto claro |
| `canonical_fingerprint` | `CHAR(64)` hex (SHA-256) | Hash do subconjunto de atributos de negócio normalizados da entidade | Detecta conteúdo equivalente submetido sob chaves diferentes |
| `entity_id` | `UUID` | Gerado no banco (`gen_random_uuid()`) ou UUIDv7 na borda confiável | Identidade imutável e interna da entidade preservada |
| `tx_id` | `UUID` | Gerado na persistência em `ledger.transactions` | Identificador único da transação |
| `correlation_id` | `UUID` | Gerado na entrada da requisição ou run do agente | Agrupa todas as etapas da mesma jornada |
| `causation_id` | `UUID` (nullable) | `tx_id` da etapa anterior | Rastreia cadeia causal em execuções multi-step |

### 2.2 Regras de canonicalização antes do hash

Antes de calcular `request_hash`, `natural_key_hash` ou `canonical_fingerprint`, o backend DEVE:

1. Normalizar strings em UTF-8 **NFC**, aplicar `trim` e colapsar espaços duplicados (e lowercase onde o domínio for *case-insensitive*, como e-mail ou código).
2. Remover campos transitórios não semânticos (`trace_id`, `sent_at`, `attempt_number`, `user_agent`).
3. Serializar números decimais em escala fixa canônica (ex.: `"150.00"`, nunca float binário).
4. Serializar JSON com chaves ordenadas alfabeticamente e sem espaços supérfluos (`sort_keys=True, separators=(',', ':')` em Python).
5. Prefixar o payload serializado com versão de canonicalização e operação (ex.: `v1|order.create|{...}`).

### 2.3 Derivação de `idempotency_key` em execuções AFK

Quando o disparo não vier de um cliente HTTP com `Idempotency-Key`, o orquestrador DEVE gerar uma chave estável entre retries:

```text
idempotency_key = "afk:" + sha256(workflow_run_id + "|" + step_id + "|" + operation + "|" + natural_key_hash)
```

> Nunca usar `uuid4()` ou `timestamp` atual na geração de `idempotency_key` dentro de um retry.

---

## 3. Schemas, Tabelas e Constraints (PostgreSQL 15+)

### 3.1 Separação de schemas

* `security`: contas identificadas exclusivamente por `account_hash`, funções auxiliares de contexto RLS e triggers de invariante.
* `entities`: registro canônico de entidades, snapshots append-only de versão, aliases de mesclagem e fila de deduplicação ambígua.
* `idempotency`: controle de estado, lock/lease e resposta cacheada das chaves de idempotência.
* `ledger`: registro mestre append-only de transações e outbox transacional.
* `audit`: trilha append-only das ações do agente, recusas de conflito e decisões de aprovação.

### 3.2 DDL completo de referência

```sql
CREATE SCHEMA IF NOT EXISTS security;
CREATE SCHEMA IF NOT EXISTS entities;
CREATE SCHEMA IF NOT EXISTS idempotency;
CREATE SCHEMA IF NOT EXISTS ledger;
CREATE SCHEMA IF NOT EXISTS audit;

-- ============================================================
-- 1. FUNÇÕES DE CONTEXTO E INTEGRIDADE
-- ============================================================

CREATE OR REPLACE FUNCTION security.current_account_hash()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    SELECT NULLIF(current_setting('app.account_hash', true), '');
$$;

CREATE OR REPLACE FUNCTION security.block_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION 'Operação % proibida na tabela append-only %.%',
        TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = '42501';
END;
$$;

CREATE OR REPLACE FUNCTION security.enforce_entity_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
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

    IF OLD.status = 'tombstoned' AND NEW.status = 'active' THEN
        RAISE EXCEPTION 'Entidade em tombstone não pode voltar a active sem fluxo de restauração'
            USING ERRCODE = '22023';
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION security.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- ============================================================
-- 2. SCHEMA: security
-- ============================================================

CREATE TABLE security.accounts (
    account_hash          TEXT PRIMARY KEY
                          CHECK (account_hash ~ '^[0-9a-f]{64}$'),
    external_subject_ref  TEXT NOT NULL UNIQUE,
    status                TEXT NOT NULL DEFAULT 'active'
                          CHECK (status IN ('active', 'suspended', 'anonymized')),
    kms_key_ref           TEXT, -- referência à DEK por conta para crypto-shredding (LGPD)
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_accounts_updated_at
    BEFORE UPDATE ON security.accounts
    FOR EACH ROW EXECUTE FUNCTION security.touch_updated_at();

-- ============================================================
-- 3. SCHEMA: entities (Preservação + Deduplicação)
-- ============================================================

CREATE TABLE entities.entity_registry (
    entity_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_hash            TEXT NOT NULL
                            REFERENCES security.accounts(account_hash),
    entity_type             TEXT NOT NULL
                            CHECK (char_length(entity_type) BETWEEN 2 AND 64),
    natural_key_hash        TEXT NOT NULL
                            CHECK (natural_key_hash ~ '^[0-9a-f]{64}$'),
    canonical_fingerprint   TEXT NOT NULL
                            CHECK (canonical_fingerprint ~ '^[0-9a-f]{64}$'),
    payload_jsonb           JSONB NOT NULL, -- somente atributos estruturados não sensíveis
    pii_envelope            BYTEA,          -- campos PII cifrados com DEK da conta (AES-256-GCM)
    current_version         INTEGER NOT NULL DEFAULT 1 CHECK (current_version >= 1),
    status                  TEXT NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'superseded', 'tombstoned', 'archived')),
    superseded_by_entity_id UUID,
    tombstone_reason        TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_entity_account_id UNIQUE (account_hash, entity_id),
    CONSTRAINT fk_entity_superseded_same_account
        FOREIGN KEY (account_hash, superseded_by_entity_id)
        REFERENCES entities.entity_registry (account_hash, entity_id)
);

-- Garante unicidade da chave natural apenas entre registros ativos da mesma conta
CREATE UNIQUE INDEX uq_entity_active_natural_key
    ON entities.entity_registry (account_hash, entity_type, natural_key_hash)
    WHERE status = 'active';

CREATE INDEX idx_entity_fingerprint
    ON entities.entity_registry (account_hash, entity_type, canonical_fingerprint);

CREATE TRIGGER trg_entity_invariants
    BEFORE UPDATE ON entities.entity_registry
    FOR EACH ROW EXECUTE FUNCTION security.enforce_entity_invariants();

-- Snapshots imutáveis de cada versão da entidade
CREATE TABLE entities.entity_versions (
    account_hash            TEXT NOT NULL,
    entity_id               UUID NOT NULL,
    version                 INTEGER NOT NULL CHECK (version >= 1),
    canonical_fingerprint   TEXT NOT NULL
                            CHECK (canonical_fingerprint ~ '^[0-9a-f]{64}$'),
    payload_jsonb           JSONB NOT NULL,
    pii_envelope            BYTEA,
    status_at_version       TEXT NOT NULL,
    created_by_actor        TEXT NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_hash, entity_id, version),
    FOREIGN KEY (account_hash, entity_id)
        REFERENCES entities.entity_registry (account_hash, entity_id)
);

CREATE TRIGGER trg_entity_versions_append_only
    BEFORE UPDATE OR DELETE ON entities.entity_versions
    FOR EACH ROW EXECUTE FUNCTION security.block_mutation();

-- Redirecionamento permanente de chaves duplicadas mescladas para a entidade canônica
CREATE TABLE entities.entity_aliases (
    account_hash            TEXT NOT NULL,
    entity_type             TEXT NOT NULL,
    alias_natural_key_hash  TEXT NOT NULL
                            CHECK (alias_natural_key_hash ~ '^[0-9a-f]{64}$'),
    canonical_entity_id     UUID NOT NULL,
    reason                  TEXT NOT NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_hash, entity_type, alias_natural_key_hash),
    FOREIGN KEY (account_hash, canonical_entity_id)
        REFERENCES entities.entity_registry (account_hash, entity_id)
);

CREATE TRIGGER trg_entity_aliases_append_only
    BEFORE UPDATE OR DELETE ON entities.entity_aliases
    FOR EACH ROW EXECUTE FUNCTION security.block_mutation();

-- Quarentena para duplicidade ambígua (nunca mesclada automaticamente)
CREATE TABLE entities.dedup_candidates (
    candidate_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_hash        TEXT NOT NULL,
    entity_type         TEXT NOT NULL,
    primary_entity_id   UUID NOT NULL,
    secondary_entity_id UUID NOT NULL,
    match_score         NUMERIC(5,4) NOT NULL CHECK (match_score BETWEEN 0 AND 1),
    match_rule          TEXT NOT NULL,
    resolution_status   TEXT NOT NULL DEFAULT 'pending_review'
                        CHECK (resolution_status IN ('pending_review', 'merged', 'distinct', 'dismissed')),
    resolved_by         TEXT,
    resolved_at         TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (primary_entity_id <> secondary_entity_id),
    FOREIGN KEY (account_hash, primary_entity_id)
        REFERENCES entities.entity_registry (account_hash, entity_id),
    FOREIGN KEY (account_hash, secondary_entity_id)
        REFERENCES entities.entity_registry (account_hash, entity_id)
);

CREATE UNIQUE INDEX uq_dedup_pair_pending
    ON entities.dedup_candidates (
        account_hash,
        LEAST(primary_entity_id, secondary_entity_id),
        GREATEST(primary_entity_id, secondary_entity_id)
    )
    WHERE resolution_status = 'pending_review';

-- ============================================================
-- 4. SCHEMA: idempotency (Claim atômico + Lease + Replay)
-- ============================================================

CREATE TABLE idempotency.keys (
    account_hash      TEXT NOT NULL
                      REFERENCES security.accounts(account_hash),
    operation         TEXT NOT NULL
                      CHECK (char_length(operation) BETWEEN 2 AND 96),
    idempotency_key   TEXT NOT NULL
                      CHECK (idempotency_key ~ '^[A-Za-z0-9:_-]{16,128}$'),
    request_hash      TEXT NOT NULL
                      CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    state             TEXT NOT NULL
                      CHECK (state IN ('processing', 'awaiting_approval', 'succeeded', 'failed_retryable', 'failed_terminal')),
    response_status   INTEGER,
    response_body     JSONB,
    tx_id             UUID,
    attempt_count     INTEGER NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
    locked_until      TIMESTAMPTZ,
    last_error_code   TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at        TIMESTAMPTZ,
    PRIMARY KEY (account_hash, operation, idempotency_key),
    CONSTRAINT chk_idemp_success_response
        CHECK (state <> 'succeeded' OR response_status IS NOT NULL)
);

CREATE INDEX idx_idemp_stale_processing
    ON idempotency.keys (locked_until)
    WHERE state = 'processing';

CREATE TRIGGER trg_idemp_updated_at
    BEFORE UPDATE ON idempotency.keys
    FOR EACH ROW EXECUTE FUNCTION security.touch_updated_at();

-- ============================================================
-- 5. SCHEMA: ledger (Transações append-only + Outbox)
-- ============================================================

CREATE TABLE ledger.transactions (
    tx_id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_hash        TEXT NOT NULL
                        REFERENCES security.accounts(account_hash),
    operation           TEXT NOT NULL,
    idempotency_key     TEXT NOT NULL,
    request_hash        TEXT NOT NULL
                        CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    entity_id           UUID,
    correlation_id      UUID NOT NULL,
    causation_id        UUID,
    actor_type          TEXT NOT NULL
                        CHECK (actor_type IN ('user', 'agent_afk', 'system')),
    actor_id            TEXT NOT NULL,
    status              TEXT NOT NULL
                        CHECK (status IN ('committed', 'compensated', 'rejected', 'pending_approval')),
    supersedes_tx_id    UUID,
    payload_delta       JSONB NOT NULL DEFAULT '{}'::jsonb,
    before_state_hash   TEXT CHECK (before_state_hash IS NULL OR before_state_hash ~ '^[0-9a-f]{64}$'),
    after_state_hash    TEXT CHECK (after_state_hash IS NULL OR after_state_hash ~ '^[0-9a-f]{64}$'),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_tx_account_id UNIQUE (account_hash, tx_id),
    CONSTRAINT uq_tx_idempotency UNIQUE (account_hash, operation, idempotency_key),
    CONSTRAINT fk_tx_idempotency_key
        FOREIGN KEY (account_hash, operation, idempotency_key)
        REFERENCES idempotency.keys (account_hash, operation, idempotency_key),
    CONSTRAINT fk_tx_entity_same_account
        FOREIGN KEY (account_hash, entity_id)
        REFERENCES entities.entity_registry (account_hash, entity_id), -- MATCH SIMPLE (permite entity_id NULL)
    CONSTRAINT fk_tx_supersedes_same_account
        FOREIGN KEY (account_hash, supersedes_tx_id)
        REFERENCES ledger.transactions (account_hash, tx_id)
);

CREATE INDEX idx_tx_account_created
    ON ledger.transactions (account_hash, created_at DESC);

CREATE INDEX idx_tx_correlation
    ON ledger.transactions (account_hash, correlation_id);

CREATE TRIGGER trg_transactions_append_only
    BEFORE UPDATE OR DELETE ON ledger.transactions
    FOR EACH ROW EXECUTE FUNCTION security.block_mutation();

CREATE TABLE ledger.outbox_events (
    event_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_hash    TEXT NOT NULL,
    tx_id           UUID NOT NULL,
    event_type      TEXT NOT NULL,
    payload         JSONB NOT NULL,
    status          TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'published', 'dead_letter')),
    attempts        INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_retry_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at    TIMESTAMPTZ,
    last_error      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (account_hash, tx_id)
        REFERENCES ledger.transactions (account_hash, tx_id)
);

CREATE INDEX idx_outbox_pending
    ON ledger.outbox_events (next_retry_at)
    WHERE status = 'pending';

-- ============================================================
-- 6. SCHEMA: audit (Trilha imutável de decisões e recusas)
-- ============================================================

CREATE TABLE audit.agent_action_log (
    log_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_hash      TEXT NOT NULL
                      REFERENCES security.accounts(account_hash),
    tx_id             UUID,
    correlation_id    UUID NOT NULL,
    action_name       TEXT NOT NULL,
    outcome           TEXT NOT NULL
                      CHECK (outcome IN ('executed', 'replayed', 'dedup_blocked', 'conflict_mismatch', 'paused_hitl', 'denied', 'error')),
    idempotency_key   TEXT,
    request_hash      TEXT CHECK (request_hash IS NULL OR request_hash ~ '^[0-9a-f]{64}$'),
    metadata          JSONB NOT NULL DEFAULT '{}'::jsonb, -- sem PII ou segredos
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (account_hash, tx_id)
        REFERENCES ledger.transactions (account_hash, tx_id)
);

CREATE INDEX idx_audit_account_created
    ON audit.agent_action_log (account_hash, created_at DESC);

CREATE TRIGGER trg_audit_append_only
    BEFORE UPDATE OR DELETE ON audit.agent_action_log
    FOR EACH ROW EXECUTE FUNCTION security.block_mutation();
```

> **Nota sobre tentativas sem conta válida:** eventos com token inválido ou `account_hash` inexistente devem ser registrados no log de segurança/SIEM da plataforma (fora das tabelas com FK para `security.accounts`), evitando poluição ou bypass de RLS.

---

## 4. Privilégios Restritos por `account_hash` (Roles + RLS)

### 4.1 Segregação de roles

| Role | Finalidade | `BYPASSRLS` | Permissões principais |
|---|---|---|---|
| `app_migrator` | Somente CI/CD de migrations (nunca em runtime) | Não (owner) | DDL nos schemas |
| `app_provisioning_rw` | Serviço de auth/onboarding | Não | `INSERT` / `UPDATE (status, kms_key_ref)` em `security.accounts` |
| `app_agent_rw` | Backend e ferramentas do agente | **Não** | Escopo mínimo por RLS no `account_hash` ativo; sem `DELETE`/`TRUNCATE`/DDL |
| `app_outbox_worker` | Dispatcher isolado do outbox | Sim* | **Apenas** `SELECT`/`UPDATE` em `ledger.outbox_events` (sem acesso às demais tabelas) |
| `app_auditor_ro` | Leitura de conformidade/BI autorizado | Não | `SELECT` via views ou contexto explícito |

\*Em PostgreSQL, `BYPASSRLS` é atributo de role (não de tabela). Por isso, `app_outbox_worker` NÃO deve receber nenhum `GRANT` em `security`, `entities`, `idempotency`, `ledger.transactions` ou `audit`.

### 4.2 Grants mínimos e bloqueio de `PUBLIC`

```sql
-- Bloqueio padrão
REVOKE ALL ON SCHEMA security, entities, idempotency, ledger, audit FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA security, entities, idempotency, ledger, audit FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA security FROM PUBLIC;

-- Roles de runtime (definir senhas/IAM fora do código via secret manager)
CREATE ROLE app_agent_rw NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE ROLE app_outbox_worker NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS NOREPLICATION;

-- USAGE nos schemas necessários
GRANT USAGE ON SCHEMA security, entities, idempotency, ledger, audit TO app_agent_rw;
GRANT EXECUTE ON FUNCTION security.current_account_hash() TO app_agent_rw;

-- security.accounts: somente leitura da própria conta
GRANT SELECT ON security.accounts TO app_agent_rw;

-- entities: sem DELETE; UPDATE restrito às colunas mutáveis
GRANT SELECT, INSERT ON entities.entity_registry TO app_agent_rw;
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

GRANT SELECT, INSERT ON entities.entity_versions TO app_agent_rw;
GRANT SELECT, INSERT ON entities.entity_aliases TO app_agent_rw;
GRANT SELECT, INSERT ON entities.dedup_candidates TO app_agent_rw;
GRANT UPDATE (resolution_status, resolved_by, resolved_at) ON entities.dedup_candidates TO app_agent_rw;

-- idempotency: sem DELETE; atualização controlada do ciclo de vida
GRANT SELECT, INSERT ON idempotency.keys TO app_agent_rw;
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

-- ledger & audit: estritamente append-only para o agente
GRANT SELECT, INSERT ON ledger.transactions TO app_agent_rw;
GRANT SELECT, INSERT ON ledger.outbox_events TO app_agent_rw;
GRANT SELECT, INSERT ON audit.agent_action_log TO app_agent_rw;

-- Outbox worker: isolado exclusivamente na tabela de fila
GRANT USAGE ON SCHEMA ledger TO app_outbox_worker;
GRANT SELECT ON ledger.outbox_events TO app_outbox_worker;
GRANT UPDATE (status, attempts, next_retry_at, published_at, last_error)
    ON ledger.outbox_events TO app_outbox_worker;
```

### 4.3 Ativação obrigatória de `FORCE ROW LEVEL SECURITY`

Aplicar em todas as tabelas com `account_hash`:

```sql
DO $$
DECLARE
    tbl TEXT;
    target_tables TEXT[] := ARRAY[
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

-- Políticas de UPDATE somente nas tabelas mutáveis permitidas
CREATE POLICY pol_update_entity_registry ON entities.entity_registry
    FOR UPDATE TO app_agent_rw
    USING (account_hash = security.current_account_hash())
    WITH CHECK (account_hash = security.current_account_hash());

CREATE POLICY pol_update_dedup_candidates ON entities.dedup_candidates
    FOR UPDATE TO app_agent_rw
    USING (account_hash = security.current_account_hash())
    WITH CHECK (account_hash = security.current_account_hash());

CREATE POLICY pol_update_idempotency_keys ON idempotency.keys
    FOR UPDATE TO app_agent_rw
    USING (account_hash = security.current_account_hash())
    WITH CHECK (account_hash = security.current_account_hash());
```

### 4.4 Regras de segurança de sessão e connection pooling

* **Sempre** definir o contexto com escopo de transação usando `set_config` parametrizado (`is_local = true`):
  ```sql
  BEGIN;
  SELECT set_config('app.account_hash', $1, true);
  -- ... operações idempotentes ...
  COMMIT;
  ```
* **Nunca** usar `SET app.account_hash = ...` no escopo de sessão quando houver PgBouncer ou pool de conexões — evita vazamento de contexto entre contas.
* **Evitar `SECURITY DEFINER`**; caso seja indispensável em rotina administrativa específica, fixar `SET search_path = pg_catalog, security`, validar `account_hash` explicitamente e revogar `EXECUTE` de `PUBLIC`.

---

## 5. Protocolo de Execução Transacional (Agente -> Banco)

Toda ação mutante do agente DEVE executar exatamente esta sequência:

1. **Autenticar na borda (fora do LLM):** validar JWT/sessão, resolver `account_hash` via HMAC-SHA256 com pepper e verificar `security.accounts.status = 'active'`.
2. **Normalizar e gerar hashes:** calcular `request_hash`, `natural_key_hash` e `canonical_fingerprint`. Obter ou derivar `idempotency_key`.
3. **Abrir transação curta e ativar RLS:** `BEGIN;` -> `SELECT set_config('app.account_hash', $account_hash, true);`.
4. **Claim atômico da chave de idempotência:**
   ```sql
   INSERT INTO idempotency.keys (
       account_hash, operation, idempotency_key, request_hash, state, locked_until
   )
   VALUES ($1, $2, $3, $4, 'processing', now() + interval '2 minutes')
   ON CONFLICT (account_hash, operation, idempotency_key) DO NOTHING
   RETURNING account_hash, operation, idempotency_key, state, request_hash;
   ```
5. **Se houver conflito (zero linhas retornadas):** ler a linha com `SELECT ... FOR UPDATE` e aplicar a matriz de decisão da seção 6.2.
6. **Se o claim for adquirido (ou retomado após lease expirado / `failed_retryable`):**
   * Consultar `entities.entity_aliases` antes de criar nova entidade (garante redirecionamento para a entidade canônica).
   * Persistir/atualizar `entities.entity_registry` + inserir snapshot em `entities.entity_versions`.
   * Inserir registro mestre em `ledger.transactions` (mesmo `account_hash`, `operation`, `idempotency_key`, `request_hash`).
   * Se houver efeito colateral externo (e-mail, pagamento, webhook, CRM), **não chamar API externa dentro da transação aberta**: inserir evento em `ledger.outbox_events`.
   * Atualizar `idempotency.keys` para `succeeded` (ou `awaiting_approval` se exigir HITL) gravando `response_status`, `response_body`, `tx_id` e `locked_until = NULL`.
   * Inserir linha em `audit.agent_action_log` com `outcome = 'executed'` (ou `'paused_hitl'`).
   * `COMMIT;`.
7. **Entrega externa assíncrona:** `app_outbox_worker` lê eventos `pending`, envia à API externa repassando a mesma `idempotency_key` no provedor, e atualiza o status para `published` (ou backoff / `dead_letter`).

---

## 6. Política de Deduplicação e Resolução de Conflitos

### 6.1 Camadas de deduplicação

| Camada | Chave / Regra | Ação em caso de colisão |
|---|---|---|
| **1. Requisição (exata)** | `(account_hash, operation, idempotency_key)` + `request_hash` | Replay do resultado se hash bater; `409 Conflict` se payload divergir |
| **2. Alias histórico** | `(account_hash, entity_type, alias_natural_key_hash)` | Redireciona transparentemente para `canonical_entity_id` |
| **3. Entidade (natural key ativa)** | Índice parcial `uq_entity_active_natural_key` | Retorna/atualiza entidade existente versionando em `entity_versions` |
| **4. Entidade (fingerprint exato)** | `(account_hash, entity_type, canonical_fingerprint)` | Bloqueia criação duplicada e registra `dedup_blocked` em auditoria |
| **5. Similaridade ambígua** | Regras fuzzy/semânticas (ex.: nome/endereço próximos) | **Não mesclar automaticamente**; gravar em `entities.dedup_candidates` (`pending_review`) e pausar para revisão humana |

### 6.2 Matriz de decisão ao reencontrar uma `idempotency_key`

| Estado atual | `request_hash` | Condição adicional | Ação obrigatória |
|---|---|---|---|
| `succeeded` | Igual | — | Retornar `response_status` e `response_body` salvos; logar `replayed` |
| `awaiting_approval` | Igual | — | Retornar status pendente sem reexecutar nem reenviar notificação |
| `processing` | Igual | `locked_until > now()` | Não executar em paralelo; retornar `409`/`425` (com `Retry-After`) |
| `processing` | Igual | `locked_until <= now()` | Worker anterior caiu: assumir lease (`attempt_count + 1`) e retomar com segurança |
| `failed_retryable` | Igual | — | Incrementar `attempt_count`, renovar `locked_until` e reexecutar dentro do limite |
| `failed_terminal` | Igual | — | Retornar falha terminal determinística sem loop |
| Qualquer estado | **Diferente** | — | **Recusar com `409 Conflict`** (`idempotency_key_payload_mismatch`) e auditar |

---

## 7. Política de Preservação de Entidades e Conformidade LGPD

1. **Append-only para transações e auditoria:** nenhuma correção financeira, operacional ou de estado altera registros antigos em `ledger.transactions`. Correções são registradas como nova transação com `status = 'compensated'` e `supersedes_tx_id` apontando para a original.
2. **Versionamento de entidades:** toda mudança válida em `entities.entity_registry` incrementa `current_version` e grava snapshot integral em `entities.entity_versions` na mesma transação.
3. **Ciclo de vida lógico (sem `DELETE`):**
   * `active` -> entidade vigente e alvo de deduplicação natural.
   * `superseded` -> substituída/mesclada; `superseded_by_entity_id` aponta para a entidade sobrevivente e um alias é inserido em `entities.entity_aliases`.
   * `tombstoned` -> removida logicamente do fluxo de negócio com `tombstone_reason`, preservando integridade referencial.
   * `archived` -> elegível para migração para armazenamento frio após janela de retenção definida pelo domínio.
4. **Exclusão de dados pessoais (LGPD) vs. preservação de histórico:** dados pessoais identificáveis ficam isolados em `pii_envelope`, cifrados com DEK específica da conta referenciada em `security.accounts.kms_key_ref`. Em solicitação legal de eliminação, destrói-se/revoga-se a DEK (*crypto-shredding*), limpa-se `pii_envelope` via rotina privilegiada auditada e marca-se `security.accounts.status = 'anonymized'`. O `account_hash`, `tx_id`, timestamps e hashes de integridade permanecem intactos para trilha de auditoria e obrigações legais.
5. **Retenção de chaves de idempotência:** o cache de resposta (`response_body`) pode seguir janela de expiração (ex.: 7–90 dias conforme domínio), mas os registros mínimos de `idempotency.keys` referenciados por `ledger.transactions` **DEVEM** ser preservados enquanto durar a retenção do ledger.

---

## 8. Anti-padrões Proibidos e Portões HITL

### Proibido para o agente
* Executar qualquer query sem `set_config('app.account_hash', ..., true)` dentro de `BEGIN ... COMMIT`.
* Aceitar `account_hash` vindo do texto do usuário, tool arg gerado pelo LLM ou payload não autenticado.
* Fazer chamada HTTP/webhook/envio externo dentro de transação aberta do PostgreSQL.
* Ignorar `request_hash` ao reaproveitar uma `idempotency_key`.
* Mesclar entidades ambíguas em silêncio ou usar `DELETE` / `TRUNCATE` em dados de negócio.
* Usar `BYPASSRLS`, `SUPERUSER` ou credencial `app_migrator` no runtime do agente.
* Persistir PII em texto claro em `payload_jsonb`, `metadata` de auditoria ou logs de aplicação.

### Ações que exigem pausa para aprovação humana (HITL)
* Mesclagem manual de `entities.dedup_candidates`.
* Compensação ou estorno acima do teto operacional definido pelo domínio.
* Restauração de entidade em `tombstoned` para `active`.
* Execução de anonimização / *crypto-shredding* de conta.

---

## 9. Critérios de Aceitação e Testes Obrigatórios

Antes de considerar a implementação concluída, o agente DEVE garantir aprovação automatizada nos seguintes cenários:

- [ ] **Replay idempotente:** enviar 2x a mesma `(account_hash, operation, idempotency_key, payload)` retorna o mesmo resultado e cria apenas 1 linha em `ledger.transactions` e 1 linha em `ledger.outbox_events`.
- [ ] **Concorrência real:** disparar 10 requisições simultâneas com a mesma chave resulta em exatamente 1 execução de escrita e nenhuma duplicidade em `entities.entity_registry`.
- [ ] **Detecção de divergência:** reenviar a mesma `idempotency_key` com payload diferente retorna `409 Conflict` e registra `conflict_mismatch` em `audit.agent_action_log`.
- [ ] **Retomada após queda (AFK):** registro em `processing` com `locked_until` expirado é retomado incrementando `attempt_count` sem duplicar transação.
- [ ] **Isolamento RLS fail-closed:** query executada como `app_agent_rw` sem `app.account_hash` retorna zero linhas; escrita falha.
- [ ] **Isolamento cruzado entre contas:** usando `account_hash_A`, é impossível ler, atualizar, inserir ou referenciar via FK um `entity_id` ou `tx_id` pertencente a `account_hash_B`.
- [ ] **Imutabilidade e privilégios:** `UPDATE` e `DELETE` em `ledger.transactions`, `entities.entity_versions`, `entities.entity_aliases` e `audit.agent_action_log` falham com erro `42501`.
- [ ] **Deduplicação e preservação:** entidades equivalentes não criam duplicata ativa; mesclagem aprovada grava alias em `entities.entity_aliases` e redireciona chamadas futuras à entidade canônica.
- [ ] **Ausência de vazamento em pool:** após `COMMIT`, a mesma conexão física reutilizada sem novo `set_config` retorna zero linhas.
