#!/usr/bin/env bash
# Teste de fumaça da stack: balanceamento, login, gravação/leitura via Nginx, pgvector e leitura do banco pelas réplicas.
# Precisa das variáveis de login com que a stack subiu (.env ou ambiente). Tudo o que ele cria no banco é apagado no fim.
# Outra stack: COMPOSE_PROJECT_NAME (padrão criarce), COMPOSE_FILE e BASE, com a mesma origem de APP_FRONTEND_URL.
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="${BASE:-http://localhost:8080}"
DB_USER="${POSTGRES_USER:-criarce}"
DB_NAME="${POSTGRES_DB:-criarce}"
# Arquivo fora da lista do portfólio real: o smoke nunca toca em linhas existentes.
ARQUIVO="smoke-containers.webp"
EMAIL="smoke@criarce.invalid"
TOKEN=$(openssl rand -hex 32)
COOKIE="Cookie: criarce_sessao=$TOKEN"

falhar() { echo "FALHOU: $*" >&2; exit 1; }
psql_stack() { docker compose exec -T postgres psql -U "$DB_USER" -d "$DB_NAME" -tA -c "$1"; }
inserir_portfolio() { psql_stack "insert into startups_portfolio (arquivo, nome, segmento, descricao, ordem) values ('$ARQUIVO', '$1', 'smoke', 'smoke', 0) on conflict (arquivo) do nothing" >/dev/null; }
# Conta do usuário do smoke; as demais nunca entram na limpeza.
CONTA="(select account_hash from security.accounts where external_subject_ref in (select id::text from users where email = '$EMAIL'))"
# Os gatilhos append-only valem também para o superusuário; `replica` os desliga só nesta transação.
# Antes de apagar o usuário volta a `origin`, porque `replica` desliga também as chaves estrangeiras e o cascade das sessões.
limpar() {
  psql_stack "begin;
    set local session_replication_role = replica;
    delete from audit.agent_action_log where account_hash in $CONTA;
    delete from ledger.outbox_events where account_hash in $CONTA;
    delete from ledger.transactions where account_hash in $CONTA;
    delete from idempotency.keys where account_hash in $CONTA;
    delete from entities.dedup_candidates where account_hash in $CONTA;
    delete from entities.entity_aliases where account_hash in $CONTA;
    delete from entities.entity_versions where account_hash in $CONTA;
    delete from entities.entity_registry where account_hash in $CONTA;
    delete from security.accounts where account_hash in $CONTA;
    set local session_replication_role = origin;
    delete from startups_portfolio where arquivo = '$ARQUIVO';
    delete from planos where usuario_id in (select id from users where email = '$EMAIL');
    delete from users where email = '$EMAIL';
    commit" >/dev/null
}
# Corpo da resposta e, na última linha, o código HTTP.
criar_plano() { curl -s -w '\n%{http_code}' -X POST "$BASE/api/plans" -H "$COOKIE" -H 'content-type: application/json' -H "Idempotency-Key: $1" -d "{\"nome\":\"$2\"}"; }
id_do_plano() { sed -n 's/.*"id":"\([^"]*\)".*/\1/p' <<<"$1"; }
# Código HTTP e destino do redirecionamento, sem seguir.
destino() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$1"; }

trap limpar EXIT
limpar # sobra de execução interrompida

echo "1) balanceamento: 30 requisições a /api/health"
instancias=$(for _ in $(seq 30); do curl -fsS "$BASE/api/health"; echo; done | sed -n 's/.*"instancia":"\([^"]*\)".*/\1/p' | sort | uniq -c)
echo "$instancias"
[ "$(echo "$instancias" | wc -l)" -ge 3 ] || falhar "menos de 3 instâncias distintas"

echo "2) login obrigatório"
codigo=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/plans")
[ "$codigo" = 401 ] || falhar "GET /api/plans sem sessão devolveu $codigo"
obtido=$(destino "$BASE/planos")
[ "$obtido" = "307 $BASE/entrar" ] || falhar "/planos sem sessão devolveu $obtido"
obtido=$(destino "$BASE/auth/google")
[[ "$obtido" == "302 https://accounts.google.com/"* ]] || falhar "/auth/google devolveu $obtido"

echo "3) o code do Google não vai para o log do Nginx"
code="code-$(openssl rand -hex 16)"
marca="marca-$(openssl rand -hex 16)"
resposta=$(curl -si "$BASE/auth/google/callback?code=$code&state=smoke")
grep -q '^HTTP/[0-9.]* 403' <<<"$resposta" || falhar "callback sem cookie devolveu ${resposta%%$'\r'*}"
grep -qi '^referrer-policy: no-referrer' <<<"$resposta" || falhar "callback sem Referrer-Policy: no-referrer"
# A marca, pedida depois, prova que o log já foi escrito e está sendo lido.
curl -fsS -o /dev/null "$BASE/api/health?$marca"
for _ in $(seq 10); do
  log=$(docker compose logs --no-color nginx 2>&1)
  grep -qF "$marca" <<<"$log" && break
  sleep 1
done
grep -qF "$marca" <<<"$log" || falhar "log do Nginx sem a requisição de controle"
! grep -qF "$code" <<<"$log" || falhar "o code apareceu no log do Nginx"

echo "4) sem GOOGLE_CLIENT_ID o app não inicia"
if saida=$(timeout 60 docker compose run --rm --no-deps -T -e GOOGLE_CLIENT_ID= app 2>&1); then falhar "o app iniciou sem GOOGLE_CLIENT_ID"; fi
grep -qF "GOOGLE_CLIENT_ID: ausente" <<<"$saida" || falhar "o erro não cita GOOGLE_CLIENT_ID: $saida"

echo "5) gravação idempotente e leitura pelo Nginx, com sessão"
psql_stack "with u as (insert into users (email, email_verified) values ('$EMAIL', true) returning id)
  insert into sessoes (token_hash, user_id, expira_em)
  select encode(sha256('$TOKEN'::bytea), 'hex'), id, now() + interval '1 hour' from u" >/dev/null
resposta=$(curl -fsS -X POST "$BASE/api/plans" -H "$COOKIE" -H "Origin: $BASE" -H 'content-type: application/json' -d '{"nome":"Smoke Containers"}')
id=$(sed -n 's/.*"id":"\([^"]*\)".*/\1/p' <<<"$resposta")
chave="smoke-$(openssl rand -hex 16)"
resposta=$(criar_plano "$chave" "Smoke Containers")
[ "${resposta##*$'\n'}" = 201 ] || falhar "POST /api/plans devolveu ${resposta##*$'\n'}"
id=$(id_do_plano "$resposta")
[ -n "$id" ] || falhar "POST /api/plans não devolveu id"
for i in $(seq 5); do
  codigo=$(curl -s -o /dev/null -w '%{http_code}' -H "$COOKIE" "$BASE/api/plans/$id")
  [ "$codigo" = 200 ] || falhar "GET /api/plans/$id devolveu $codigo na leitura $i"
done
resposta=$(criar_plano "$chave" "Smoke Containers")
[ "$(id_do_plano "$resposta")" = "$id" ] || falhar "o reenvio com a mesma chave não devolveu o plano $id"
resposta=$(criar_plano "$chave" "Smoke Outro Nome")
[ "${resposta##*$'\n'}" = 409 ] || falhar "a mesma chave com outro nome devolveu ${resposta##*$'\n'}"
transacoes=$(psql_stack "select count(*), count(*) filter (where actor_id = encode(sha256('$TOKEN'::bytea), 'hex')) from ledger.transactions where account_hash in $CONTA")
[ "$transacoes" = "1|1" ] || falhar "transações da conta e com o hash da sessão: $transacoes, esperado 1|1"
# to_jsonb mostra bytea em hexadecimal, então o envelope é conferido à parte: sem o nome e sem gzip aberto,
# no início ou depois dos 28 bytes de IV e tag. O terceiro byte do gzip (08) evita acerto por acaso no conteúdo cifrado.
envelopes=$(psql_stack "select count(*), count(*) filter (where pii_envelope is null
    or linha like '%Smoke Containers%'
    or position(convert_to('Smoke Containers', 'UTF8') in pii_envelope) > 0
    or '\x1f8b08'::bytea in (substring(pii_envelope from 1 for 3), substring(pii_envelope from 29 for 3)))
  from (select account_hash, pii_envelope, to_jsonb(e)::text as linha from entities.entity_registry e
    union all select account_hash, pii_envelope, to_jsonb(v)::text from entities.entity_versions v) t
  where account_hash in $CONTA")
[ "$envelopes" = "2|0" ] || falhar "plano e versão da conta, e quantos estão em texto claro: $envelopes, esperado 2|0"
# O nome vem do postgres.js: separa o app do psql e do pgAdmin, que usam o superusuário.
logins=$(psql_stack "select string_agg(distinct usename, ',') from pg_stat_activity where datname = current_database() and application_name = 'postgres.js'")
[ "$logins" = criarce_app ] || falhar "o app conecta ao banco como '$logins', esperado criarce_app"

echo "6) extensão pgvector"
[ -n "$(psql_stack "select extversion from pg_extension where extname='vector'")" ] || falhar "extensão vector ausente"

echo "7) réplicas leem startups_portfolio"
nome="Smoke Containers $(date +%s)"
inserir_portfolio "$nome"
for i in 1 2 3; do
  corpo=$(curl -fsS "$BASE/entrar")
  grep -qF "$nome" <<<"$corpo" || falhar "/entrar sem '$nome' na requisição $i"
done

echo "OK"
