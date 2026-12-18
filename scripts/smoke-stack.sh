#!/usr/bin/env bash
# Teste de fumaça da stack: balanceamento, gravação/leitura via Nginx, pgvector e leitura do banco pelas réplicas.
# Os planos criados aqui ficam no banco (não há API de exclusão); stacks novas de CI começam vazias.
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="${BASE:-http://localhost:8080}"
DB_USER="${POSTGRES_USER:-criarce}"
DB_NAME="${POSTGRES_DB:-criarce}"
# Arquivo fora da lista do portfólio real: o smoke nunca toca em linhas existentes.
ARQUIVO="smoke-containers.webp"

falhar() { echo "FALHOU: $*" >&2; exit 1; }
psql_stack() { docker compose -p criarce exec -T postgres psql -U "$DB_USER" -d "$DB_NAME" -tA -c "$1"; }
inserir_portfolio() { psql_stack "insert into startups_portfolio (arquivo, nome, segmento, descricao, ordem) values ('$ARQUIVO', '$1', 'smoke', 'smoke', 0) on conflict (arquivo) do nothing" >/dev/null; }
limpar_portfolio() { psql_stack "delete from startups_portfolio where arquivo = '$ARQUIVO'" >/dev/null; }

echo "1) balanceamento: 30 requisições a /api/health"
instancias=$(for _ in $(seq 30); do curl -fsS "$BASE/api/health"; echo; done | sed -n 's/.*"instancia":"\([^"]*\)".*/\1/p' | sort | uniq -c)
echo "$instancias"
[ "$(echo "$instancias" | wc -l)" -ge 3 ] || falhar "menos de 3 instâncias distintas"

echo "2) gravação e leitura pelo Nginx"
resposta=$(curl -fsS -X POST "$BASE/api/plans" -H 'content-type: application/json' -d '{"nome":"Smoke Containers"}')
id=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' <<<"$resposta")
[ -n "$id" ] || falhar "POST /api/plans não devolveu id"
for i in $(seq 5); do
  codigo=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/plans/$id")
  [ "$codigo" = 200 ] || falhar "GET /api/plans/$id devolveu $codigo na leitura $i"
done

echo "3) extensão pgvector"
[ -n "$(psql_stack "select extversion from pg_extension where extname='vector'")" ] || falhar "extensão vector ausente"

echo "4) réplicas leem startups_portfolio"
nome="Smoke Containers $(date +%s)"
trap limpar_portfolio EXIT
limpar_portfolio # sobra de execução interrompida faria o insert ser ignorado
inserir_portfolio "$nome"
for i in 1 2 3; do
  corpo=$(curl -fsS "$BASE/entrar")
  grep -qF "$nome" <<<"$corpo" || falhar "/entrar sem '$nome' na requisição $i"
done

echo "OK"
