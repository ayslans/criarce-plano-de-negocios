# Conteinerização com balanceamento de carga: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rodar o app inteiro em containers (Next.js em 3 réplicas atrás de um Nginx que distribui a carga, PostgreSQL 17 com pgvector, pgAdmin e um job de migração) com um único `docker compose up`.

**Architecture:** Imagem multi-stage do Next em modo `standalone`, sem dependências de desenvolvimento e rodando como usuário sem privilégios. O compose sobe `postgres` (imagem `pgvector/pgvector:pg17`), `migrar` (roda `npm run db:migrar` uma vez e termina), `app` com `deploy.replicas: 3` e `DATABASE_URL` apontando para o Postgres, e `nginx` como ponto único de entrada, com `least_conn` entre as réplicas. Estado compartilhado fica só no banco; o repositório SQL já serializa gravações com `FOR UPDATE`, então réplicas concorrentes são seguras.

**Tech Stack:** Docker Engine 29 e Compose 2.40 no WSL (Ubuntu 26.04), Node 26, Next.js 16 standalone, Nginx 1.29, PostgreSQL 17 + pgvector, pgAdmin 4.

**Spec:** pedido do usuário nesta sessão: "instale o docker pelo wsl e o pgvector, pgadmin também. conteinerize a aplicação nas principais tecnologias, criando uma distribuição de carga entre os containers". Não há documento de design separado; as decisões abaixo são do controlador.

## Global Constraints

- Docker roda no WSL (`wsl -d Ubuntu -- bash -lc "cd /mnt/c/<repo> && docker compose ..."`); não usar Docker Desktop. Git Bash está quebrado: comandos do Windows em PowerShell.
- Nome do projeto compose: `criarce` (`name: criarce` no topo). Nunca parar, remover ou alterar containers, imagens ou volumes de outros projetos (`listmonk-*`, `vtx-*`). Limpeza só com `docker compose -p criarce ...`.
- Portas no host, todas em `127.0.0.1`: Nginx `8080`, pgAdmin `5050`, Postgres `5432`. As réplicas do app não publicam porta.
- Segredos só por variável de ambiente com padrão de desenvolvimento no compose (`${POSTGRES_PASSWORD:-criarce}`); valores reais vão em `.env`, que já é ignorado pelo Git. Documentar as variáveis em `.env.example`.
- A demo do GitHub Pages (`GITHUB_PAGES=1`) e o modo sem banco (`npm run dev` sem `DATABASE_URL`) continuam funcionando sem mudança.
- A extensão `vector` é criada só no banco do compose, por script em `docker-entrypoint-initdb.d`; nenhuma migração Drizzle cria a extensão (nenhum código usa vetores ainda).
- Textos em pt-BR sem travessão; código direto, early returns, sem `any`.
- Commits terminam com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Réplica reiniciando ou fora do ar: o Nginx não deve mandar tráfego para ela por muito tempo (`max_fails`/`fail_timeout`) e o app inteiro não cai.
2. Banco ainda subindo: `app` só inicia depois de `postgres` saudável e `migrar` concluído com sucesso; migração que falha impede o app de subir.
3. Duas gravações simultâneas no mesmo plano chegando a réplicas diferentes: nenhuma perde dados (garantido pelo repositório SQL; o smoke test grava pelo Nginx e lê de volta).
4. Upload grande ou cabeçalho `Host`/`X-Forwarded-*`: o Nginx repassa `Host`, `X-Forwarded-For` e `X-Forwarded-Proto` e limita o corpo a 2 MB.
5. Imagem com segredo embutido ou rodando como root: o `.dockerignore` exclui `.env*`, `data/`, `.git`, `node_modules`, `.next`, e o container roda como usuário `node`.

---

### Task 1: Imagem do app

**Files:**
- Modify: `next.config.ts` (só o objeto `servidor`: `output: "standalone"` quando `NEXT_OUTPUT=standalone`, variável definida no `Dockerfile`; `npm run start` e o `build-local.bat` seguem com `next start`)
- Create: `Dockerfile`, `.dockerignore`, `src/app/api/health/route.ts`
- Test: `src/app/api/__tests__/health.test.ts`

**Interfaces:**
- Produces: imagem que escuta `PORT` (padrão 3000) em `0.0.0.0`; `GET /api/health` responde `200 { "ok": true, "instancia": <os.hostname()> }` com `Cache-Control: no-store`. Stage `builder` contém todas as dependências e o código (usado pelo job `migrar` da Task 2 com `target: builder`).

- [ ] **Step 1: Teste da rota de saúde:** `GET()` retorna status 200, corpo `{ ok: true, instancia: os.hostname() }` e cabeçalho `cache-control` igual a `no-store`.
- [ ] **Step 2:** rodar `npx vitest run src/app/api/__tests__/health.test.ts`, esperar FAIL.
- [ ] **Step 3:** implementar a rota (`export const dynamic = "force-dynamic"`).
- [ ] **Step 4:** `Dockerfile` multi-stage em `node:26-slim`: `deps` (`npm ci`), `builder` (copia o código, `npm run build`), `runner` (`NODE_ENV=production`, `HOSTNAME=0.0.0.0`, copia `.next/standalone`, `.next/static` e `public`, `USER node`, `EXPOSE 3000`, `HEALTHCHECK` que chama `/api/health` com `node -e "fetch(...)"`, `CMD ["node","server.js"]`). `output: "standalone"` só no objeto `servidor` do `next.config.ts` e só com `NEXT_OUTPUT=standalone`.
- [ ] **Step 5:** `.dockerignore` com `.git`, `node_modules`, `.next`, `out`, `data`, `.env*` (mantendo `!.env.example`), `.superpowers`, `coverage`, `reference`.
- [ ] **Step 6:** verificar no WSL: `docker build -t criarce-app:dev .` conclui; `docker run --rm -d -p 127.0.0.1:3999:3000 --name criarce-teste criarce-app:dev`; `curl -s localhost:3999/api/health` responde `{"ok":true,...}`; `docker inspect --format '{{.Config.User}}' criarce-app:dev` imprime `node`; depois `docker rm -f criarce-teste`.
- [ ] **Step 7:** `npm run test`, `npm run lint`, `npm run typecheck`, e `GITHUB_PAGES=1 npx next build` ainda gera `out/` (apagar `out/` e a variável depois).
- [ ] **Step 8: Commit** `feat(docker): imagem standalone do app com healthcheck`.

### Task 2: Stack completa com balanceamento

**Files:**
- Modify: `docker-compose.yml`, `.env.example`
- Create: `docker/nginx.conf`, `docker/postgres/init/01-pgvector.sql`, `docker/pgadmin/servers.json`, `scripts/smoke-stack.sh`

**Interfaces:**
- Consumes: imagem e stage `builder` da Task 1; `GET /api/health`.
- Produces: `docker compose up -d --build` sobe a stack; `bash scripts/smoke-stack.sh` (variável `BASE`, padrão `http://localhost:8080`) termina com código 0 quando tudo está certo.

- [ ] **Step 1:** `docker-compose.yml` com `name: criarce` e os serviços:
  - `postgres`: `pgvector/pgvector:pg17`, usuário/senha/banco por variável com padrão `criarce`, volume `criarce-pgdata`, `./docker/postgres/init` montado em `/docker-entrypoint-initdb.d:ro`, healthcheck `pg_isready`, porta `127.0.0.1:5432:5432`.
  - `migrar`: `build: { context: ., target: builder }`, `command: npm run db:migrar`, `DATABASE_URL` para `postgres`, `depends_on: postgres: service_healthy`, `restart: "no"`.
  - `app`: build do stage final, `deploy.replicas: 3`, `DATABASE_URL` para `postgres`, `depends_on: migrar: service_completed_successfully`, `restart: unless-stopped`, sem `ports`.
  - `nginx`: `nginx:1.29-alpine`, monta `docker/nginx.conf` em `/etc/nginx/conf.d/default.conf:ro`, porta `127.0.0.1:8080:80`, `depends_on: app: service_healthy`.
  - `pgadmin`: `dpage/pgadmin4`, e-mail e senha por variável (padrão `admin@criarce.local` / `criarce`), `PGADMIN_CONFIG_SERVER_MODE: "False"`, `servers.json` montado em `/pgadmin4/servers.json:ro`, porta `127.0.0.1:5050:80`, volume `criarce-pgadmin`.
- [ ] **Step 2:** `docker/nginx.conf`: `upstream app { least_conn; server app:3000 max_fails=3 fail_timeout=10s; }` com `resolver 127.0.0.11 valid=10s` e resolução que enxerga as 3 réplicas; `proxy_set_header Host`, `X-Forwarded-For`, `X-Forwarded-Proto`; `add_header X-Upstream $upstream_addr always`; `client_max_body_size 2m`; `proxy_next_upstream error timeout http_502 http_503`; `gzip on`; `/_next/static/` com `expires 1y` e `Cache-Control: public, immutable`.
- [ ] **Step 3:** `01-pgvector.sql` com `CREATE EXTENSION IF NOT EXISTS vector;` e `servers.json` com o servidor `CriarCE` (`Host: postgres`, `Port: 5432`, `MaintenanceDB: criarce`, `Username: criarce`).
- [ ] **Step 4:** `scripts/smoke-stack.sh` (bash, `set -euo pipefail`): faz 30 requisições a `$BASE/api/health` e falha se houver menos de 3 valores distintos de `instancia`; cria um plano com `POST $BASE/api/plans`, lê com `GET $BASE/api/plans/<id>` 5 vezes e falha se algum não for 200; checa `docker compose -p criarce exec -T postgres psql -U criarce -tAc "select extversion from pg_extension where extname='vector'"` não vazio.
- [ ] **Step 5:** `.env.example`: documentar `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `PGADMIN_DEFAULT_EMAIL`, `PGADMIN_DEFAULT_PASSWORD` (comentados, com os padrões).
- [ ] **Step 6:** verificar no WSL: `docker compose up -d --build`; `docker compose ps` mostra 3 `app` saudáveis, `migrar` com `Exited (0)`; `bash scripts/smoke-stack.sh` termina 0; `curl -sI localhost:5050` responde 200 ou 302; parar uma réplica (`docker stop criarce-app-1`) e o smoke de saúde continua respondendo 200 em todas as 30 requisições; `docker compose down` (sem `-v`).
- [ ] **Step 7: Commit** `feat(docker): stack com nginx, 3 réplicas, pgvector e pgadmin`.

### Task 3: CI e documentação

**Files:**
- Modify: `.github/workflows/ci.yml`, `README.md`

- [ ] **Step 1:** job `contrato-postgres`: serviço passa a `pgvector/pgvector:pg17`.
- [ ] **Step 2:** novo job `stack` (`ubuntu-latest`, timeout 20 min): checkout, `docker compose up -d --build --wait`, `bash scripts/smoke-stack.sh`, e em falha `docker compose logs --no-color`; sempre `docker compose down -v` no fim.
- [ ] **Step 3:** README: seção "Containers" com o diagrama (Nginx → 3 réplicas → PostgreSQL/pgvector, pgAdmin ao lado), como subir no WSL, endereços (`localhost:8080`, `localhost:5050`), como escalar (`docker compose up -d --scale app=5`), e o aviso de que `docker compose up -d postgres` sobe só o banco para o `npm run dev`. Atualizar a tabela de comandos. pt-BR, sem travessão.
- [ ] **Step 4:** push da branch e os 4 jobs verdes no CI.
- [ ] **Step 5: Commit** `ci: smoke da stack em containers` e `docs: containers e balanceamento de carga`.

## Fora deste plano

Kubernetes ou Swarm, TLS no Nginx, imagem publicada em registry, backups do volume do Postgres, uso do pgvector no app.
