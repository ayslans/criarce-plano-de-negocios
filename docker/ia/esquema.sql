-- Base de conhecimento da IA, trazida de vtx-rag-agents-airflow. Repetível: preparar.sh o aplica a cada execução.
set client_min_messages = warning;

create extension if not exists vector;

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id text not null,
  source_uri text not null,
  filename text not null,
  content_hash char(64) not null,
  status text not null default 'indexed',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_documents_tenant_hash unique (tenant_id, content_hash)
);

create table if not exists document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  tenant_id text not null,
  chunk_index int not null,
  content text not null,
  metadata jsonb not null default '{}',
  embedding vector(1536) not null,
  tsv tsvector generated always as (to_tsvector('portuguese', content)) stored,
  created_at timestamptz not null default now()
);

-- Histórico da ingestão, sem chave estrangeira: reenviar um documento recria a linha dele, e o histórico fica.
create table if not exists ingestion_events (
  id bigint generated always as identity primary key,
  run_id text not null,
  tenant_id text not null,
  source_uri text not null,
  content_hash char(64) not null,
  document_id uuid,
  status text not null check (status in ('indexed', 'skipped', 'empty')),
  chunk_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (run_id, tenant_id, source_uri)
);

create index if not exists idx_chunks_document_id on document_chunks (document_id);
create index if not exists idx_chunks_tenant_id on document_chunks (tenant_id);
create index if not exists idx_chunks_embedding_hnsw on document_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists idx_chunks_tsv_gin on document_chunks using gin (tsv);
create index if not exists idx_ingestion_events_tenant_created on ingestion_events (tenant_id, created_at);

-- Sem app.current_tenant na transação, nenhuma linha aparece.
alter table documents enable row level security;
alter table documents force row level security;
alter table document_chunks enable row level security;
alter table document_chunks force row level security;
alter table ingestion_events enable row level security;
alter table ingestion_events force row level security;

drop policy if exists tenant_isolation on documents;
create policy tenant_isolation on documents
  using (tenant_id = current_setting('app.current_tenant', true))
  with check (tenant_id = current_setting('app.current_tenant', true));
drop policy if exists tenant_isolation on document_chunks;
create policy tenant_isolation on document_chunks
  using (tenant_id = current_setting('app.current_tenant', true))
  with check (tenant_id = current_setting('app.current_tenant', true));
drop policy if exists tenant_isolation on ingestion_events;
create policy tenant_isolation on ingestion_events
  using (tenant_id = current_setting('app.current_tenant', true))
  with check (tenant_id = current_setting('app.current_tenant', true));

-- Junta a busca por significado e a por palavras, somando as posições de cada uma (Reciprocal Rank Fusion).
-- Roda com os privilégios de quem chama, então a RLS vale aqui.
create or replace function hybrid_search_chunks(
  query_text text,
  query_embedding vector(1536),
  match_count int default 5,
  rrf_k int default 60
)
returns table (chunk_id uuid, document_id uuid, content text, metadata jsonb, rrf_score double precision)
language sql
stable
as $$
  -- Basta uma das palavras: a consulta leva o resumo do negócio, e nenhum trecho teria todas.
  with consulta as (
    select replace(plainto_tsquery('portuguese', query_text)::text, '&', '|')::tsquery as palavras
  ),
  semantic as (
    select id, row_number() over (order by embedding <=> query_embedding) as rank_ix
    from document_chunks
    order by embedding <=> query_embedding
    limit match_count * 4
  ),
  lexical as (
    select id, row_number() over (order by ts_rank_cd(tsv, palavras) desc) as rank_ix
    from document_chunks, consulta
    where tsv @@ palavras
    order by ts_rank_cd(tsv, palavras) desc
    limit match_count * 4
  ),
  fused as (
    select id, coalesce(1.0 / (rrf_k + s.rank_ix), 0) + coalesce(1.0 / (rrf_k + l.rank_ix), 0) as score
    from semantic s full join lexical l using (id)
  )
  select c.id, c.document_id, c.content, c.metadata, f.score::double precision
  from fused f join document_chunks c on c.id = f.id
  order by f.score desc
  limit match_count;
$$;

grant select on documents, document_chunks to criarce_ia_leitura;
grant select, insert, update, delete on documents, document_chunks, ingestion_events to criarce_ia_ingestao;
