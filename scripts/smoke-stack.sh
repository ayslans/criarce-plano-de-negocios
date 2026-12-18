#!/usr/bin/env bash
# Teste de fumaça da stack: balanceamento, gravação/leitura via Nginx, pgvector e leitura do banco pelas réplicas.
# Os planos criados aqui ficam no banco (não há API de exclusão); stacks novas de CI começam vazias.
set -euo pipefail

BASE="${BASE:-http://localhost:8080}"
PSQL=(docker compose -p criarce exec -T postgres psql -U criarce -tA)
falhar() { echo "FALHOU: $*" >&2; exit 1; }

echo "1) balanceamento: 30 requisições a /api/health"
instancias=$(for _ in $(seq 30); do curl -fsS "$BASE/api/health"; echo; done | sed -n 's/.*"instancia":"\([^"]*\)".*/\1/p' | sort | uniq -c)
echo "$instancias"
[ "$(echo "$instancias" | wc -l)" -ge 3 ] || falhar "menos de 3 instâncias distintas"

echo "2) gravação e leitura pelo Nginx"
id=$(curl -fsS -X POST "$BASE/api/plans" -H 'content-type: application/json' -d '{"nome":"Smoke Containers"}' | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
[ -n "$id" ] || falhar "POST /api/plans não devolveu id"
for i in $(seq 5); do
  codigo=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/plans/$id")
  [ "$codigo" = 200 ] || falhar "GET /api/plans/$id devolveu $codigo na leitura $i"
done

echo "3) extensão pgvector"
[ -n "$("${PSQL[@]}" -c "select extversion from pg_extension where extname='vector'")" ] || falhar "extensão vector ausente"

echo "4) réplicas leem startups_portfolio"
nome="Smoke Containers $(date +%s)"
trap '"${PSQL[@]}" -c "delete from startups_portfolio where arquivo = '"'"'vale-tech.webp'"'"'" >/dev/null' EXIT
"${PSQL[@]}" -c "insert into startups_portfolio (arquivo, nome, segmento, descricao, ordem) values ('vale-tech.webp', '$nome', 'smoke', 'smoke', 0) on conflict (arquivo) do update set nome = excluded.nome" >/dev/null
for i in 1 2 3; do
  curl -fsS "$BASE/entrar" | grep -qF "$nome" || falhar "/entrar sem '$nome' na requisição $i"
done

echo "OK"