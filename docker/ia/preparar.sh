#!/usr/bin/env bash
# Prepara a base de conhecimento da IA no PostgreSQL da stack: papéis, bancos e esquema.
# Pode ser repetido: cria o que falta, reaplica as senhas e mantém os documentos.
# Fica fora de docker-entrypoint-initdb.d, que só roda em volume novo.
set -euo pipefail

for nome in IA_DB_SENHA_LEITURA IA_DB_SENHA_INGESTAO; do
  [ -n "${!nome:-}" ] || { echo "$nome: ausente" >&2; exit 1; }
done

psql -v ON_ERROR_STOP=1 -q <<'SQL'
-- As senhas não vão para o log do servidor, nem quando um comando falha.
set log_statement = 'none';
set log_min_duration_statement = -1;
set log_min_error_statement = 'panic';
\getenv leitura IA_DB_SENHA_LEITURA
\getenv ingestao IA_DB_SENHA_INGESTAO

select format('create role %I', papel)
from unnest(array['criarce_ia_leitura', 'criarce_ia_ingestao']) papel
where not exists (select from pg_roles where rolname = papel) \gexec
alter role criarce_ia_leitura login nosuperuser nobypassrls nocreatedb nocreaterole password :'leitura';
alter role criarce_ia_ingestao login nosuperuser nobypassrls nocreatedb nocreaterole password :'ingestao';

select 'create database criarce_ia'
where not exists (select from pg_database where datname = 'criarce_ia') \gexec
select 'create database airflow_meta owner criarce_ia_ingestao'
where not exists (select from pg_database where datname = 'airflow_meta') \gexec
revoke all on database criarce_ia, airflow_meta from public;
grant connect on database criarce_ia to criarce_ia_leitura, criarce_ia_ingestao;
SQL

psql -v ON_ERROR_STOP=1 -q --single-transaction -d criarce_ia -f "$(dirname "$0")/esquema.sql"
echo "Base da IA pronta."
