#!/usr/bin/env bash
# Teste de fumaça da stack: balanceamento, login com Bearer, divisão entre API e Next.js, gravação/leitura de plano e
# jornada via Nginx, tipos de conta, equipe de duas pessoas, envio, parecer e avanço, documentos de texto, lista de compras, pgvector, leitura do banco pelas réplicas, limite de tentativas
# de login e, com a IA configurada, a base dela. Nenhum e-mail é enviado: o convite da equipe é gravado direto no banco,
# e o parecer e o envio da lista, que avisam a equipe, são pulados quando a stack tem o envio configurado.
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
COLEGA="smoke-colega@criarce.invalid"
MENTOR="smoke-mentor@criarce.invalid"
CRIARCE="smoke-criarce@criarce.invalid"
TOKEN=$(openssl rand -hex 32)
COOKIE="Cookie: criarce_sessao=$TOKEN"

falhar() { echo "FALHOU: $*" >&2; exit 1; }
psql_stack() { docker compose exec -T postgres psql -U "$DB_USER" -d "$DB_NAME" -tA -c "$1"; }
inserir_portfolio() { psql_stack "insert into startups_portfolio (arquivo, nome, segmento, descricao, ordem) values ('$ARQUIVO', '$1', 'smoke', 'smoke', 0) on conflict (arquivo) do nothing" >/dev/null; }
# Pessoas do smoke, e as contas delas e das equipes delas; as demais nunca entram na limpeza.
PESSOAS="(select id from users where email in ('$EMAIL', '$COLEGA', '$MENTOR', '$CRIARCE'))"
CONTA="(select account_hash from security.accounts where external_subject_ref in (
  select id::text from users where id in $PESSOAS union all select 'equipe:' || equipe_id from equipe_pessoas where usuario_id in $PESSOAS))"
# Os gatilhos append-only valem também para o superusuário; `replica` os desliga só nesta transação.
# Antes de apagar o usuário volta a `origin`, porque `replica` desliga também as chaves estrangeiras e o cascade das sessões.
limpar() {
  psql_stack "begin;
    create temp table smoke_equipes on commit drop as select distinct equipe_id from equipe_pessoas where usuario_id in $PESSOAS;
    set local session_replication_role = replica;
    delete from equipe_passagens where participacao_id in (select id from equipe_pessoas where equipe_id in (select equipe_id from smoke_equipes));
    delete from equipe_guardados where participacao_id in (select id from equipe_pessoas where equipe_id in (select equipe_id from smoke_equipes));
    delete from audit.agent_action_log where account_hash in $CONTA;
    delete from ledger.outbox_events where account_hash in $CONTA;
    delete from ledger.transactions where account_hash in $CONTA;
    delete from idempotency.keys where account_hash in $CONTA;
    delete from entities.dedup_candidates where account_hash in $CONTA;
    delete from entities.entity_aliases where account_hash in $CONTA;
    delete from entities.pareceres where account_hash in $CONTA;
    delete from entities.lista_versoes where account_hash in $CONTA;
    delete from entities.documento_envios where account_hash in $CONTA;
    delete from entities.entity_versions where account_hash in $CONTA;
    delete from entities.entity_registry where account_hash in $CONTA;
    delete from entities.jornadas where account_hash in $CONTA;
    delete from security.accounts where account_hash in $CONTA;
    set local session_replication_role = origin;
    delete from startups_portfolio where arquivo = '$ARQUIVO';
    delete from vinculos where equipe_id in (select equipe_id from smoke_equipes) or mentor_id in $PESSOAS;
    delete from fase_conclusoes where equipe_id in (select equipe_id from smoke_equipes);
    delete from convites where equipe_id in (select equipe_id from smoke_equipes);
    delete from equipe_pessoas where equipe_id in (select equipe_id from smoke_equipes);
    delete from equipes where id in (select equipe_id from smoke_equipes);
    delete from planos where usuario_id in $PESSOAS;
    delete from users where id in $PESSOAS;
    commit" >/dev/null
}
# Corpo da resposta e, na última linha, o código HTTP.
criar_plano() { curl -s -w '\n%{http_code}' -X POST "$BASE/api/plans" -H "$BEARER" -H "Origin: $BASE" -H 'content-type: application/json' -H "Idempotency-Key: $1" -d "{\"nome\":\"$2\"}"; }
id_do_plano() { sed -n 's/.*"id":"\([^"]*\)".*/\1/p' <<<"$1"; }
codigo_de() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
# Cria a pessoa, se faltar, abre uma sessão de uma hora e devolve o Bearer: entrar <e-mail> <tipo>.
entrar() {
  local token
  token=$(openssl rand -hex 32)
  psql_stack "with u as (insert into users (email, email_verified, tipo) values ('$1', true, '$2')
      on conflict (email) do update set tipo = excluded.tipo returning id)
    insert into sessoes (token_hash, user_id, expira_em)
    select encode(sha256('$token'::bytea), 'hex'), id, now() + interval '1 hour' from u" >/dev/null
  curl -fsS -X POST "$BASE/auth/token" -H "Cookie: criarce_sessao=$token" -H "Origin: $BASE" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p'
}
# pedir <Bearer> <método> <caminho> [opções do curl]: a resposta com os cabeçalhos, para as três funções seguintes.
pedir() { curl -si -X "$2" "$BASE$3" -H "Authorization: Bearer $1" -H "Origin: $BASE" -H 'content-type: application/json' "${@:4}" | tr -d '\r'; }
codigo_em() { sed -n '1s/^[^ ]* \([0-9]*\).*/\1/p' <<<"$1"; }
versao_em() { sed -n 's/^plano-versao: //Ip' <<<"$1"; }
corpo_em() { sed '1,/^$/d' <<<"$1"; }
# O corpo de uma resposta só vai para a saída quando é um erro do app: os demais podem trazer dados de pessoas.
erro_em() { [[ "$1" != '{"erro"'* ]] || echo ": $1"; }
exigir() { [ "$(codigo_em "$1")" = "$2" ] || falhar "$3 devolveu $(codigo_em "$1"), esperado $2$(erro_em "$(corpo_em "$1")")"; }
# gravar <Bearer> <seção> <corpo> <Plano-Base>
gravar() { pedir "$1" PATCH "/api/plans/$id/sections/$2" -H "Idempotency-Key: smoke-$(openssl rand -hex 16)" -H "Plano-Base: $4" -d "$3"; }
# Endereço da réplica que respondeu: a API atende na porta 8000 e o Next.js, na 3000.
servidor() { curl -s -o /dev/null -D - "$BASE$1" | tr -d '\r' | sed -n 's/^x-upstream: //Ip'; }
# Código HTTP e destino do redirecionamento, sem seguir.
destino() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$1"; }

# Base da IA. A senha pode estar só no .env, que o Compose lê e este script não.
senha_ia() { docker compose config --environment | sed -n "s/^$1=//p"; }
IA_LEITURA=$(senha_ia IA_DB_SENHA_LEITURA)
IA_INGESTAO=$(senha_ia IA_DB_SENHA_INGESTAO)
# Pelo nome do serviço, porque em 127.0.0.1 a imagem do Postgres aceita qualquer senha.
ia_sql() { docker compose exec -T -e PGPASSWORD="$2" postgres psql -h postgres -U "$1" -d "$3" -qtA -c "$4" 2>&1; }
ia_leitura() { ia_sql criarce_ia_leitura "$IA_LEITURA" "$@"; }
ia_ingestao() { ia_sql criarce_ia_ingestao "$IA_INGESTAO" "$@"; }
ia_dono() { docker compose exec -T postgres psql -U "$DB_USER" -d criarce_ia -v ON_ERROR_STOP=1 -qtA -c "$1"; }
limpar_tudo() {
  limpar
  [ -z "$IA_LEITURA" ] || ia_dono "delete from documents where tenant_id = 'smoke'" >/dev/null
}

trap limpar_tudo EXIT
limpar # sobra de execução interrompida

echo "1) balanceamento: 30 requisições a /api/health"
instancias=$(for _ in $(seq 30); do curl -fsS "$BASE/api/health"; echo; done | sed -n 's/.*"instancia":"\([^"]*\)".*/\1/p' | sort | uniq -c)
echo "$instancias"
[ "$(echo "$instancias" | wc -l)" -ge 3 ] || falhar "menos de 3 instâncias distintas"

echo "2) login obrigatório"
for caminho in /api/plans /api/jornada; do
  codigo=$(codigo_de "$BASE$caminho")
  [ "$codigo" = 401 ] || falhar "GET $caminho sem sessão devolveu $codigo"
done
for caminho in /planos /jornada; do
  obtido=$(destino "$BASE$caminho")
  [ "$obtido" = "307 $BASE/entrar" ] || falhar "$caminho sem sessão devolveu $obtido"
done
obtido=$(destino "$BASE/auth/google")
[[ "$obtido" == "302 https://accounts.google.com/"* ]] || falhar "/auth/google devolveu $obtido"
psql_stack "with u as (insert into users (email, email_verified) values ('$EMAIL', true) returning id)
  insert into sessoes (token_hash, user_id, expira_em)
  select encode(sha256('$TOKEN'::bytea), 'hex'), id, now() + interval '1 hour' from u" >/dev/null
resposta=$(curl -s -w '\n%{http_code}' -X POST "$BASE/auth/token" -H "$COOKIE" -H "Origin: $BASE")
[ "${resposta##*$'\n'}" = 200 ] || falhar "POST /auth/token devolveu ${resposta##*$'\n'}"
BEARER="Authorization: Bearer $(sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p' <<<"$resposta")"
codigo=$(codigo_de -H "$COOKIE" "$BASE/api/plans")
[ "$codigo" = 401 ] || falhar "GET /api/plans só com o cookie devolveu $codigo"

echo "3) a API atende /api e /auth, e o Next.js, o resto"
for caminho in /api /api/ /api/health /api/entrada //api/plans /auth /auth/ /auth/google /auth/google/callback; do
  obtido=$(servidor "$caminho")
  [[ "$obtido" == *:8000 ]] || falhar "$caminho foi atendido por '$obtido', esperado a API"
done
for caminho in /entrar /saude /planos /jornada; do
  obtido=$(servidor "$caminho")
  [[ "$obtido" == *:3000 ]] || falhar "$caminho foi atendido por '$obtido', esperado o Next.js"
done
ambiente=$(docker compose exec -T app env) || falhar "não foi possível ler o ambiente do container do Next.js"
grep -q '^API_URL=' <<<"$ambiente" || falhar "o ambiente do container do Next.js veio sem API_URL"
proibidas=$(cut -d= -f1 <<<"$ambiente" | grep -xE 'GOOGLE_CLIENT_SECRET|SESSION_SECRET|RESEND_API_KEY|DATABASE_URL|OPENAI_API_KEY|IA_.*' || true)
[ -z "$proibidas" ] || falhar "o container do Next.js recebeu: $proibidas"

echo "4) o code do Google não vai para o log do Nginx"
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

echo "5) sem GOOGLE_CLIENT_ID a API não inicia"
if saida=$(timeout 60 docker compose run --rm --no-deps -T -e GOOGLE_CLIENT_ID= api 2>&1); then falhar "a API iniciou sem GOOGLE_CLIENT_ID"; fi
grep -qF "GOOGLE_CLIENT_ID: ausente" <<<"$saida" || falhar "o erro não cita GOOGLE_CLIENT_ID: $saida"

echo "6) gravação e leitura de plano e jornada pelo Nginx, com Bearer"
chave="smoke-$(openssl rand -hex 16)"
resposta=$(criar_plano "$chave" "Smoke Containers")
[ "${resposta##*$'\n'}" = 201 ] || falhar "POST /api/plans devolveu ${resposta##*$'\n'}"
id=$(id_do_plano "$resposta")
[ -n "$id" ] || falhar "POST /api/plans não devolveu id"
# Uma chave mestra diferente da do banco só aparece ao abrir um plano gravado.
for i in $(seq 5); do
  resposta=$(curl -s -w '\n%{http_code}' -H "$BEARER" "$BASE/api/plans/$id")
  [ "${resposta##*$'\n'}" = 200 ] || falhar "GET /api/plans/$id devolveu ${resposta##*$'\n'} na leitura $i"
  grep -qF "Smoke Containers" <<<"$resposta" || falhar "GET /api/plans/$id sem o nome do plano na leitura $i"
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
# Perfil e trilha: a leitura devolve o que foi gravado, e o banco guarda só o envelope cifrado.
jornada='{"perfil":{"nome":"Smoke Pessoa","startup":"Smoke Startup","papel":"Smoke Papel","cidade":"Smoke Cidade","telefone":"(85) 90000-0000","maiorDeIdade":true},"trilha":"tracao"}'
resposta=$(curl -s -w '\n%{http_code}' -X PUT "$BASE/api/jornada" -H "$BEARER" -H "Origin: $BASE" -H 'content-type: application/json' -d "$jornada")
[ "$resposta" = "$jornada"$'\n'200 ] || falhar "PUT /api/jornada com código ou conteúdo diferente do esperado: ${resposta##*$'\n'}$(erro_em "${resposta%$'\n'*}")"
resposta=$(curl -s -w '\n%{http_code}' -H "$BEARER" "$BASE/api/jornada")
[ "$resposta" = "{\"jornada\":$jornada,\"nomeSugerido\":null,\"equipe\":null}"$'\n'200 ] || falhar "GET /api/jornada com código ou conteúdo diferente do esperado: ${resposta##*$'\n'}$(erro_em "${resposta%$'\n'*}")"
envelopes=$(psql_stack "select count(*), count(*) filter (where pii_envelope is null
    or to_jsonb(j)::text ~ 'Smoke|90000-0000|tracao'
    or exists (select from unnest(array['Smoke', '90000-0000', 'tracao']) texto where position(convert_to(texto, 'UTF8') in pii_envelope) > 0)
    or '\x1f8b08'::bytea in (substring(pii_envelope from 1 for 3), substring(pii_envelope from 29 for 3)))
  from entities.jornadas j where account_hash in $CONTA")
[ "$envelopes" = "1|0" ] || falhar "jornada da conta, e quantas estão em texto claro: $envelopes, esperado 1|0"

# O nome separa a API do psql e do pgAdmin, que usam o superusuário.
logins=$(psql_stack "select string_agg(distinct usename, ',') from pg_stat_activity where datname = current_database() and application_name = 'criarce-api'")
[ "$logins" = criarce_app ] || falhar "a API conecta ao banco como '$logins', esperado criarce_app"

# Sem consentimento, nada é enviado à OpenAI, com ou sem a chave dela.
resposta=$(curl -s -w '\n%{http_code}' -H "$BEARER" "$BASE/api/assistente")
[[ "$resposta" == *'"consentido":false}'$'\n'200 ]] || falhar "GET /api/assistente com código ou conteúdo diferente do esperado: ${resposta##*$'\n'}$(erro_em "${resposta%$'\n'*}")"
codigo=$(codigo_de -X POST "$BASE/api/plans/$id/sugestoes" -H "$BEARER" -H "Origin: $BASE" -H 'content-type: application/json' -d '{"bloco":"promocao","rascunho":{}}')
esperado=403
[[ "$resposta" == *'"disponivel":true'* ]] || esperado=404
[ "$codigo" = "$esperado" ] || falhar "sugestão sem consentimento devolveu $codigo, esperado $esperado"

codigo=$(codigo_de -X POST "$BASE/auth/logout" -H "$COOKIE" -H "Origin: $BASE")
[ "$codigo" = 204 ] || falhar "POST /auth/logout devolveu $codigo"
codigo=$(codigo_de -H "$BEARER" "$BASE/api/plans")
[ "$codigo" = 401 ] || falhar "o Bearer continuou valendo depois de sair: $codigo"

echo "7) tipos de conta, equipe de duas pessoas e edição simultânea"
ana=$(entrar "$EMAIL" startup)
bia=$(entrar "$COLEGA" startup)
mentor=$(entrar "$MENTOR" mentor)
for caminho in convites mentores startups; do
  exigir "$(pedir "$ana" GET "/api/administracao/$caminho")" 403 "a startup em /api/administracao/$caminho"
  exigir "$(pedir "$mentor" GET "/api/administracao/$caminho")" 403 "o mentor em /api/administracao/$caminho"
done
exigir "$(pedir "$ana" GET /api/mentor/startups)" 403 "a startup em /api/mentor/startups"
exigir "$(pedir "$mentor" GET /api/mentor/startups)" 200 "o mentor em /api/mentor/startups"
for caminho in plans jornada equipe; do
  exigir "$(pedir "$mentor" GET "/api/$caminho")" 403 "o mentor em /api/$caminho"
done

antes=$(corpo_em "$(pedir "$ana" GET "/api/plans/$id")")
resposta=$(pedir "$ana" POST /api/equipe)
exigir "$resposta" 201 "POST /api/equipe"
grep -qF '"situacao":"em-formacao"' <<<"$resposta" || falhar "a equipe de uma pessoa não está em formação"
equipe=$(psql_stack "select equipe_id from equipe_pessoas p join users u on u.id = p.usuario_id where u.email = '$EMAIL' and p.saida_em is null")
convite=$(openssl rand -hex 32)
psql_stack "insert into convites (email, tipo, token_hash, criado_por, expira_em, enviado_em, equipe_id)
  select '$COLEGA', 'equipe', encode(sha256('$convite'::bytea), 'hex'), id, now() + interval '1 hour', now(), '$equipe' from users where email = '$EMAIL'" >/dev/null
# O aceite entra no limite de tentativas por IP, que a execução anterior pode ter esgotado há pouco.
for _ in $(seq 10); do
  resposta=$(pedir "$bia" POST /api/convites/aceitar -d "{\"token\":\"$convite\"}")
  [ "$(codigo_em "$resposta")" = 429 ] || break
  sleep 3
done
exigir "$resposta" 200 "o aceite do convite da equipe"
grep -qF '"situacao":"formada"' <<<"$(pedir "$ana" GET /api/equipe)" || falhar "a equipe de duas pessoas não está formada"
grep -qF '"startup":"Smoke Startup"' <<<"$(pedir "$bia" GET /api/jornada)" || falhar "a colega não vê a jornada da equipe"
lida=$(pedir "$bia" GET "/api/plans/$id")
[ "$(corpo_em "$lida")" = "$antes" ] || falhar "a colega não lê o plano com o conteúdo de antes da passagem"

base=$(versao_em "$lida")
exigir "$(gravar "$ana" sumario '{"resumoNegocio":"Smoke Texto da Ana"}' "$base")" 200 "a primeira gravação do sumário"
exigir "$(gravar "$bia" parecer '{"texto":"Smoke Texto da Bia"}' "$base")" 200 "a gravação de outra seção, a partir da mesma versão"
resposta=$(gravar "$bia" sumario '{"resumoNegocio":"Smoke Texto Perdido"}' "$base")
exigir "$resposta" 409 "a gravação do sumário já mudado pela colega"
grep -qF '"motivo":"secao_alterada"' <<<"$resposta" || falhar "o conflito veio sem o motivo$(erro_em "$(corpo_em "$resposta")")"
lida=$(pedir "$bia" GET "/api/plans/$id")
{ grep -qF 'Smoke Texto da Ana' <<<"$lida" && grep -qF 'Smoke Texto da Bia' <<<"$lida"; } || falhar "o plano não reúne os textos das duas"
! grep -qF 'Smoke Texto Perdido' <<<"$lida" || falhar "a gravação recusada mudou o plano"

echo "8) envio, pausa e parecer"
enviar() { pedir "$ana" POST /api/documentos/plano/envio -H "Idempotency-Key: smoke-$(openssl rand -hex 16)" -d "{\"planoId\":\"$id\",\"versao\":\"$1\"}"; }
do_mentor="/api/mentor/startups/$equipe/documentos/plano"
# avaliar <resultado> <prazo, em JSON>: sobre o envio e o parecer que o mentor acabou de ler.
avaliar() {
  local lido envio visto
  lido=$(corpo_em "$(pedir "$mentor" GET "$do_mentor")")
  envio=$(sed -n 's/.*"envioId":"\([^"]*\)".*/\1/p' <<<"$lido")
  visto=$(sed -n 's/.*"pareceres":\[{"id":"\([^"]*\)".*/"\1"/p' <<<"$lido")
  pedir "$mentor" POST "$do_mentor/pareceres" -H "Idempotency-Key: smoke-$(openssl rand -hex 16)" \
    -d "{\"resultado\":\"$1\",\"orientacao\":\"Smoke Orientacao\",\"prazo\":$2,\"envioId\":\"$envio\",\"parecerVisto\":${visto:-null}}"
}
avanco() { corpo_em "$(pedir "$ana" GET /api/jornada/avanco)"; }
criarce=$(entrar "$CRIARCE" criarce)
resposta=$(gravar "$ana" financeiro '{"investimentoFixo":{"moveis":{"itens":[{"descricao":"Bancada","valor":900}]}},"faturamento":{"produtos":[{"descricao":"Boia","quantidade":10,"preco":50}]},"custosFixos":{"agua":80}}' "$(versao_em "$lida")")
exigir "$resposta" 200 "a gravação do financeiro"
versao=$(versao_em "$resposta")
resposta=$(enviar "$versao")
exigir "$resposta" 409 "o envio sem mentor"
grep -qF '"motivo":"sem_mentor"' <<<"$resposta" || falhar "o envio sem mentor veio sem o motivo$(erro_em "$(corpo_em "$resposta")")"
exigir "$(pedir "$mentor" GET "$do_mentor")" 403 "o mentor sem vínculo"
psql_stack "insert into vinculos (mentor_id, equipe_id, criado_por)
  select m.id, '$equipe', c.id from users m, users c where m.email = '$MENTOR' and c.email = '$CRIARCE'" >/dev/null
exigir "$(enviar "$versao")" 201 "o envio do plano"
resposta=$(gravar "$bia" sumario '{"resumoNegocio":"Smoke Texto na Pausa"}' "$versao")
exigir "$resposta" 409 "a gravação durante a avaliação"
grep -qF '"motivo":"documento_em_avaliacao"' <<<"$resposta" || falhar "a pausa veio sem o motivo$(erro_em "$(corpo_em "$resposta")")"
resposta=$(pedir "$mentor" GET "$do_mentor")
exigir "$resposta" 200 "o documento enviado, para o mentor,"
{ grep -qF 'Smoke Texto da Ana' <<<"$resposta" && ! grep -qF 'Smoke Texto na Pausa' <<<"$resposta"; } || falhar "o mentor não lê o texto enviado"
if grep -qF '"avisoPorEmail":true' <<<"$(pedir "$ana" GET /api/documentos)"; then
  echo "   parecer pulado: esta stack avisa a equipe por e-mail"
else
  exigir "$(avaliar ajustes "\"$(date -d '+10 days' +%F)\"")" 201 "o parecer com ajustes"
  grep -qF '"proximo":{"tipo":"parecer","fase":2,"documento":"plano","prazo":"' <<<"$(avanco)" || falhar "o próximo passo não é o parecer"
  resposta=$(gravar "$bia" sumario '{"resumoNegocio":"Smoke Texto Ajustado"}' "$versao")
  exigir "$resposta" 200 "a gravação durante os ajustes"
  exigir "$(enviar "$(versao_em "$resposta")")" 201 "o novo envio"
  exigir "$(avaliar aceito null)" 201 "o aceite"
  [ "$(corpo_em "$(pedir "$bia" GET /api/documentos/plano/pareceres)" | grep -oF '"orientacao":"Smoke Orientacao"' | wc -l)" = 2 ] || falhar "a colega não lê os dois pareceres"
  grep -qF '"nome":"Problema e Cliente"' <<<"$(avanco)" || falhar "o aceite não concluiu a fase 2"
  abertos=$(psql_stack "select count(*), count(*) filter (where to_jsonb(p)::text like '%Smoke%' or position(convert_to('Smoke Orientacao', 'UTF8') in envelope) > 0)
    from entities.pareceres p where account_hash in $CONTA")
  [ "$abertos" = "2|0" ] || falhar "pareceres da conta, e quantos estão em texto claro: $abertos, esperado 2|0"
  exigir "$(avaliar ajustes "\"$(date -d '+10 days' +%F)\"")" 201 "a reabertura"
  ! grep -qF '"nome":"Problema e Cliente"' <<<"$(avanco)" || falhar "a fase 2 continua concluída depois da reabertura"
fi

echo "9) conclusão de fases pelo CriarCE"
fases="/api/administracao/startups/$equipe/fases"
exigir "$(pedir "$ana" POST "$fases/1/concluir")" 403 "a conclusão pedida pela startup"
exigir "$(pedir "$mentor" POST "$fases/1/concluir")" 403 "a conclusão pedida pelo mentor"
exigir "$(pedir "$criarce" POST "$fases/2/concluir")" 409 "a conclusão de uma fase por documento"
exigir "$(pedir "$criarce" POST "$fases/1/concluir")" 204 "a conclusão da fase 1"
grep -qF '"nome":"Fundamentos de Hardware"' <<<"$(avanco)" || falhar "a fase 1 não aparece concluída"
exigir "$(pedir "$criarce" POST "$fases/1/desfazer")" 204 "o desfazer da fase 1"
! grep -qF '"nome":"Fundamentos de Hardware"' <<<"$(avanco)" || falhar "a fase 1 continua concluída depois de desfeita"

echo "10) documentos de texto e lista de compras"
texto="/api/documentos/requisitos"
# gravar_texto <Bearer> <texto> <versão lida, em JSON>
gravar_texto() { pedir "$1" PATCH "$texto/secoes/objetivos" -H "Idempotency-Key: smoke-$(openssl rand -hex 16)" -d "{\"texto\":\"$2\",\"base\":$3}"; }
resposta=$(gravar_texto "$ana" "Smoke Objetivo da Ana" null)
exigir "$resposta" 200 "a primeira gravação do Documento de Requisitos"
base=$(sed -n 's/.*"versao":\("[^"]*"\).*/\1/p' <<<"$resposta")
grep -qF 'Smoke Objetivo da Ana' <<<"$(pedir "$bia" GET "$texto")" || falhar "a colega não lê o Documento de Requisitos"
exigir "$(gravar_texto "$bia" "Smoke Objetivo da Bia" "$base")" 200 "a gravação da colega"
resposta=$(gravar_texto "$ana" "Smoke Objetivo Perdido" "$base")
exigir "$resposta" 409 "a gravação da seção já mudada pela colega"
grep -qF '"motivo":"secao_alterada"' <<<"$resposta" || falhar "o conflito do texto veio sem o motivo$(erro_em "$(corpo_em "$resposta")")"

da_lista="/api/mentor/startups/$equipe/lista"
item=$(openssl rand -hex 16)
# mudar_lista <método> <caminho> <corpo>: pelo mentor.
mudar_lista() { pedir "$mentor" "$1" "$da_lista$2" -H "Idempotency-Key: smoke-$(openssl rand -hex 16)" -d "$3"; }
itens() { echo "[{\"id\":\"$item\",\"item\":\"Smoke Sensor\",\"quantidade\":$1,\"especificacoes\":\"\",\"referencia\":\"\"}]"; }
exigir "$(pedir "$ana" GET "$da_lista")" 403 "a startup na lista do mentor"
exigir "$(mudar_lista PUT "" "{\"versao\":null,\"itens\":$(itens 2)}")" 200 "a primeira gravação da lista"
exigir "$(mudar_lista PUT "" "{\"versao\":1,\"itens\":$(itens 3)}")" 200 "a segunda gravação da lista"
resposta=$(mudar_lista PUT "" "{\"versao\":1,\"itens\":$(itens 4)}")
exigir "$resposta" 409 "a gravação sobre uma versão antiga da lista"
grep -qF '"motivo":"lista_alterada"' <<<"$resposta" || falhar "a recusa da lista veio sem o motivo$(erro_em "$(corpo_em "$resposta")")"
grep -qF '"envios":[]' <<<"$(pedir "$ana" GET /api/documentos/lista)" || falhar "a startup vê a lista antes do envio"
# Sem autorização, nenhuma pesquisa é paga, com ou sem as chaves.
codigo=$(codigo_em "$(mudar_lista POST "/itens/$item/precos" '{}')")
[[ "$codigo" =~ ^40[34]$ ]] || falhar "a pesquisa de preços sem autorização devolveu $codigo"
if grep -qF '"avisoPorEmail":true' <<<"$(pedir "$ana" GET /api/documentos)"; then
  echo "   envio da lista pulado: esta stack avisa a equipe por e-mail"
else
  exigir "$(mudar_lista POST /envios '{"versao":2}')" 201 "o envio da lista"
  resposta=$(pedir "$bia" GET /api/documentos/lista)
  { grep -qF 'Smoke Sensor' <<<"$resposta" && grep -qF '"quantidade":3' <<<"$resposta"; } || falhar "a colega não lê a lista enviada"
  grep -qF '"depois":"3"' <<<"$(pedir "$mentor" GET "$da_lista/historico")" || falhar "o histórico não traz o valor novo"
fi
abertos=$(psql_stack "select count(*) filter (where to_jsonb(l)::text like '%Smoke%' or position(convert_to('Smoke Sensor', 'UTF8') in envelope) > 0) from entities.lista_versoes l where account_hash in $CONTA")
[ "$abertos" = 0 ] || falhar "$abertos versões da lista estão em texto claro"

exigir "$(pedir "$bia" POST /api/equipe/sair -d "{\"equipe\":\"$equipe\"}")" 204 "a saída da equipe"
exigir "$(pedir "$bia" GET "/api/plans/$id")" 404 "o plano da equipe, para quem saiu,"
exigir "$(pedir "$ana" GET "/api/plans/$id")" 200 "o plano da equipe, para quem ficou,"

echo "11) extensão pgvector"
[ -n "$(psql_stack "select extversion from pg_extension where extname='vector'")" ] || falhar "extensão vector ausente"

echo "12) réplicas leem startups_portfolio"
nome="Smoke Containers $(date +%s)"
inserir_portfolio "$nome"
for i in 1 2 3; do
  corpo=$(curl -fsS "$BASE/entrar")
  grep -qF "$nome" <<<"$corpo" || falhar "/entrar sem '$nome' na requisição $i"
done

echo "13) limite de tentativas de login por IP"
# Mais pedidos do que a rajada de 20: ao menos um é recusado, mesmo logo depois de outra execução.
# O limite é por IP: por cerca de 40 s, o login por e-mail desta máquina também o encontra.
recusada=""
for _ in $(seq 30); do
  resposta=$(curl -si -X POST "$BASE/auth/senha" -H "Origin: $BASE" -H 'content-type: application/json' -d '{}' | tr -d '\r')
  if grep -q '^HTTP/[0-9.]* 429' <<<"$resposta"; then recusada="$resposta"; continue; fi
  grep -qi '^x-upstream: .*:8000$' <<<"$resposta" || falhar "/auth/senha não foi atendido pela API"
done
[ -n "$recusada" ] || falhar "30 pedidos seguidos a /auth/senha sem nenhum 429"
for esperado in "Content-Type: application/json" "Retry-After: 60" "Cache-Control: no-store" '{"erro":"Muitas tentativas. Aguarde um minuto e tente novamente."}'; do
  grep -qiF "$esperado" <<<"$recusada" || falhar "o 429 veio sem '$esperado'"
done

if [ -z "$IA_LEITURA" ]; then
  echo "14) base da IA: pulada, sem IA_DB_SENHA_LEITURA"
else
  echo "14) base da IA isolada dos planos"
  ia_dono "delete from documents where tenant_id = 'smoke';
    with d as (insert into documents (tenant_id, source_uri, filename, content_hash)
      values ('smoke', 'smoke', 'smoke', repeat('0', 64)) returning id)
    insert into document_chunks (document_id, tenant_id, chunk_index, content, embedding)
    select id, 'smoke', 0, 'Guia de sensores', array_fill(1::real, array[1536])::vector from d" >/dev/null
  # Repetir o preparo mantém o documento, que a busca abaixo encontra.
  docker compose run --rm --no-deps -T ia-preparar >/dev/null || falhar "o preparo da base da IA não pode ser repetido"
  busca="select count(*), coalesce(max(rrf_score), 0) > 0.02 from hybrid_search_chunks('Promoção. Indústria. Fabricamos sensores para irrigação.', array_fill(1::real, array[1536])::vector, 5)"
  obtido=$(ia_leitura criarce_ia "$busca")
  [ "$obtido" = "0|f" ] || falhar "a busca sem tenant devolveu $obtido, esperado 0|f"
  # Acima de 0.02 o trecho foi achado duas vezes: pelo significado e por uma das palavras da consulta.
  obtido=$(ia_leitura criarce_ia "begin; set local app.current_tenant = 'smoke'; $busca; commit")
  [ "$obtido" = "1|t" ] || falhar "a busca com tenant devolveu $obtido, esperado 1|t"
  obtido=$(ia_ingestao criarce_ia "begin; set local app.current_tenant = 'smoke'; with a as (delete from documents returning 1) select count(*) from a; rollback")
  [ "$obtido" = 1 ] || falhar "o papel de ingestão não consegue gravar na base: $obtido"
  obtido=$(ia_ingestao airflow_meta "begin; create table smoke (id int); rollback; select 1")
  [ "$obtido" = 1 ] || falhar "o papel de ingestão não consegue criar tabelas em airflow_meta: $obtido"

  [[ "$(ia_leitura criarce_ia 'delete from documents')" == *"permission denied"* ]] || falhar "o papel de leitura consegue apagar documentos"
  [[ "$(ia_leitura airflow_meta 'select 1')" == *"permission denied"* ]] || falhar "o papel de leitura entra em airflow_meta"
  # No banco dos planos, nenhum dos dois papéis tem privilégio em tabela alguma.
  privilegios="select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p', 'v', 'm') and n.nspname not in ('pg_catalog', 'information_schema')
      and has_table_privilege(c.oid, 'select, insert, update, delete')"
  for papel in ia_leitura ia_ingestao; do
    [[ "$($papel "$DB_NAME" 'select 1 from users')" == *"permission denied"* ]] || falhar "$papel lê os usuários"
    obtido=$($papel "$DB_NAME" "$privilegios")
    [ "$obtido" = 0 ] || falhar "$papel tem privilégio em tabelas do banco dos planos: $obtido"
  done
  atributos=$(psql_stack "select count(*) from pg_roles where rolname in ('criarce_ia_leitura', 'criarce_ia_ingestao') and rolcanlogin and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)")
  [ "$atributos" = 2 ] || falhar "papéis da IA com atributos inesperados"
fi

echo "15) limpeza"
limpar_tudo
restou=$(psql_stack "select (select count(*) from users where id in $PESSOAS) + (select count(*) from equipes where id = '$equipe')
  + (select count(*) from security.accounts where external_subject_ref = 'equipe:$equipe') + (select count(*) from convites where email in ('$EMAIL', '$COLEGA', '$MENTOR', '$CRIARCE'))")
[ "$restou" = 0 ] || falhar "a limpeza deixou $restou linhas"

echo "OK"
