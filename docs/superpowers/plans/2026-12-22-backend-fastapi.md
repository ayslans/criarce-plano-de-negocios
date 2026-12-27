# Backend em FastAPI com Bearer: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** mover todo o backend do Next.js para uma API FastAPI, consumida pelo navegador com Bearer, sem converter dados nem mudar o que a pessoa vê.

**Architecture:** `backend/` é um monólito modular em Python que usa o mesmo PostgreSQL, os mesmos papéis e a mesma pasta de chaves. O Nginx envia `/api/` e `/auth/` à API e o resto ao Next.js. O navegador troca o cookie de sessão por um JWT de 10 minutos, mantido em memória.

**Tech Stack:** Python 3.12, uv, FastAPI, Uvicorn, Pydantic 2, asyncpg, cryptography, PyJWT, httpx, pytest, ruff, mypy; Next.js 16.5, PostgreSQL 17.

**Spec:** `docs/superpowers/specs/2026-12-22-backend-fastapi.md`

**Depois deste plano:** `docs/superpowers/plans/2026-12-22-preenchimento-assistido-ia.md`

## Global Constraints

- Textos, erros e commits em pt-BR, sem travessão, com "IA" e nunca "AI". Código direto, early returns, ternário só em linha única. TypeScript sem `any`; Python com `mypy --strict`.
- Contrato preservado: endereços, status, mensagens de erro e `Retry-After` iguais aos de hoje. Na dúvida, vale o teste TypeScript existente.
- Datas sempre em `AAAA-MM-DDTHH:MM:SS.mmmZ`.
- Nenhuma migração de dados. O que o Python grava, o TypeScript abre, e vice-versa.
- Log nunca recebe conteúdo de plano, e-mail, token, `code` do Google, parâmetro de consulta ou `detail` de erro do PostgreSQL. Só nome do erro, SQLSTATE e status. Uvicorn sem log de acesso.
- `/docs`, `/redoc` e `/openapi.json` desligados em produção.
- A API conecta como `criarce_app`, com a senha lida de `CHAVES_DIR`. Só os comandos de operação usam o superusuário.
- Repositório público: chaves e e-mails de teste são fictícios (`@exemplo.com`, `.invalid`).
- Testes Python rodam em PostgreSQL 17 real, por `TEST_DATABASE_URL`, em banco cujo nome termina em `_test`. O auxiliar recusa outro nome.
- Docker: só o projeto `criarce` ou um descartável `criarce-teste`. Não toque em `listmonk-*` nem `vtx-*`.
- Antes de escrever código Next.js, leia o guia em `node_modules/next/dist/docs/`.
- Commits terminam com a linha `Co-Authored-By` definida na sessão. `main` está bloqueada.

## Review Focus

1. **Token vencido com texto não salvo**, por exemplo após suspender o notebook: o app renova, repete a gravação com a mesma chave e nada se perde. Teste na Task 7.
2. **Várias gravações recebem 401 ao mesmo tempo:** uma só renovação, e cada pedido é repetido uma vez. Teste na Task 7.
3. **Plano gravado pela versão antiga, e a volta para ela:** abre nos dois sentidos. Testes nas Tasks 1 e 9.
4. **Sair em outra aba:** o Bearer ainda dentro do prazo é recusado na hora. Teste na Task 3.
5. **Número em formato limite** (`10.0` em campo inteiro, `"10"`, `NaN`, `null`): aceito ou recusado como no Zod, sem apagar a seção. Teste na Task 4.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `backend/src/criarce/app.py` | Criação da FastAPI, ciclo de vida, tratadores de erro |
| `backend/src/criarce/config.py` | Variáveis de ambiente validadas |
| `backend/src/criarce/banco.py` | Pool, transações por papel, tradução de falhas |
| `backend/src/criarce/seguranca/` | `chaves`, `envelope`, `canonico`, `conta` |
| `backend/src/criarce/login/` | `sessoes`, `bearer`, `google`, `codigos`, `senhas`, `usuarios`, `cookies`, `email`, `rotas` |
| `backend/src/criarce/planos/` | `schema`, `repositorio`, `rotas` |
| `backend/src/criarce/idempotencia.py` | Executor e auditoria |
| `backend/src/criarce/portfolio.py` | `GET /api/entrada` |
| `backend/src/criarce/operacao/` | Comandos `migrar`, `importar` e `vincular` |
| `backend/migracoes/` | SQL e `_journal.json`, vindos de `drizzle/` |
| `backend/tests/vetores/`, `backend/tests/paridade/` | JSON gerado pelo TypeScript |
| `src/lib/api.ts` | `fetch` com Bearer |
| `src/lib/config-web.ts` | Configuração do Next.js, sem segredos |

**Testes portados:** as Tasks 2 a 6 levam para o pytest cada caso da suíte TypeScript indicada, com o mesmo nome. O relatório da tarefa traz a tabela caso a caso. Um caso só fica de fora com o motivo escrito.

---

## PR 1: API em paralelo

### Task 1: fundação e compatibilidade criptográfica

**Files:**
- Create: `backend/pyproject.toml`, `backend/uv.lock`, `backend/.python-version` (3.12), `backend/src/criarce/seguranca/{chaves,envelope,canonico}.py`, `backend/src/criarce/login/{cripto,senhas_hash}.py`, `backend/tests/test_vetores.py`
- Create: `scripts/gerar-vetores.ts`, `backend/tests/vetores/{typescript,python}.json`, `src/server/__tests__/vetores-python.test.ts`
- Modify: `.github/workflows/ci.yml` (job `backend`), `.github/dependabot.yml` (`uv` em `/backend`), `.dockerignore`, `.gitignore`

**Interfaces:**
- Produces: `derivar_chaves(mestra: bytes) -> Chaves` (`hash`, `cifra`), `impressao_da_chave`, `account_hash(chaves, sujeito)`, `natural_key_hash(chaves, tipo, chave)`, `ler_mestra(dir)`, `ler_senha_do_app(dir)`, `criar_segredo(dir, nome)`.
- Produces: `selar(conteudo, chave, contexto)`, `abrir(envelope, chave, contexto)`, `selar_json`, `abrir_json`.
- Produces: `canonicalizar(valor) -> str`, `hash_requisicao(chave, operacao, conteudo)`, `hash_entidade(chave, tipo, conteudo)`.
- Produces: `cifrar(texto, chave)`, `decifrar`, `hash_token(token)`, `hash_senha(senha)`, `senha_confere(senha, gravado)`, `hash_codigo(email, codigo, segredo)`.

- [ ] **Step 1: Gerar os vetores.** `scripts/gerar-vetores.ts` usa a chave mestra fictícia `"ab" * 32` e as funções atuais para gravar `typescript.json`: chaves derivadas, impressão, hashes, um envelope de texto e um de JSON com o plano padrão, token cifrado, hash de senha com acento, hash de código e os casos canônicos abaixo.

```ts
const CANONICOS = [
  { nome: "  Ação\u00a0 boa  " }, { nome: "Ac\u0327a\u0303o" }, { b: 1, a: [true, null, "x"] },
  { n: 0.1 + 0.2 }, { n: -0 }, { n: 2 ** -11 }, { n: 1e21 }, { n: 1234567.891 },
  { trace_id: "x", sent_at: 1, valor: 2, dentro: { trace_id: "fica" } }, { ausente: undefined, z: "\ufeff t \u2028" },
]
```

- [ ] **Step 2: Testes que falham.** `test_vetores.py`: cada valor do JSON é reproduzido ou aberto pelo Python; envelope com um byte trocado, contexto diferente ou menos de 28 bytes lança erro; tag truncada em `decifrar` lança erro. Porte `chaves.test.ts`, `envelope.test.ts`, `canonico.test.ts` e `cripto.test.ts`.
- [ ] **Step 3: Ver falhar.** `uv run pytest tests/test_vetores.py -v`, em `backend`. Esperado: FAIL, módulos ausentes.
- [ ] **Step 4: Implementar.** Pontos em que Python e JavaScript divergem:
  - AES-GCM: o envelope é `iv(12) | tag(16) | dados`; `cryptography` devolve `dados | tag`.
  - `toFixed(10)`: `Decimal(x).quantize(..., ROUND_HALF_UP)`; `-0` vira `0`; a partir de `1e21`, a notação é a do JavaScript.
  - Espaços: use o conjunto de `\s` do JavaScript, que inclui `\ufeff` e não inclui `\x1c` a `\x1f` nem `\x85`.
  - Chaves ordenadas por unidades UTF-16. JSON sem escape de não ASCII e sem espaços.
  - scrypt: `n=2**15, r=8, p=3, maxmem=64 MiB`, fora do laço de eventos.
- [ ] **Step 5: Caminho inverso.** Um comando Python grava `python.json` com envelope, token cifrado e hash de senha; `vetores-python.test.ts` os abre com o código TypeScript.
- [ ] **Step 6: Ver passar.** `uv run pytest`, `uv run ruff check`, `uv run mypy --strict src` e `npx vitest run src/server/__tests__/vetores-python.test.ts`. Esperado: PASS e zero avisos. O job `backend` roda os três primeiros com um serviço PostgreSQL 17, e o job `verificar` confere que regerar `typescript.json` mantém os valores determinísticos.
- [ ] **Step 7: Commit.** `feat(api): fundação em Python compatível com os dados cifrados`

### Task 2: configuração, banco, migrações e saúde

**Files:**
- Create: `backend/src/criarce/{app,config,banco,erros}.py`, `backend/src/criarce/operacao/{__main__,migrar,preparar}.py`, `backend/tests/{conftest,test_config,test_banco,test_migrar,test_isolamento}.py`
- Create: `backend/migracoes/`, cópia de `drizzle/*.sql` e `drizzle/meta/_journal.json`. A pasta `drizzle/` fica até a Task 10, e um teste exige que as nove migrações (`0000` a `0008`) sejam iguais nas duas. Migração nova entra só em `backend/migracoes/`.

**Interfaces:**
- Consumes: Task 1.
- Produces: `ler_config(env) -> Config`, com as regras e mensagens de `lerConfigAuth`. `AUTH_DESATIVADA=1` devolve `login=None` e é recusada com `AMBIENTE=producao`. `DATABASE_URL` passa a ser sempre obrigatória.
- Produces: `criar_pool(config) -> asyncpg.Pool` (máximo 5, `application_name="criarce-api"`, tempo de conexão 10 s), `com_conta(pool, account_hash)` e `com_provisionamento(pool, account_hash)`, gerenciadores de contexto que abrem transação `read_committed`, definem o papel local e `app.account_hash`.
- Produces: `BancoIndisponivel`, `ErroOperacional`, `sem_mensagem(erro) -> dict` e os tratadores que devolvem `{"erro": ...}`.
- Produces: `python -m criarce.operacao migrar`; `GET /api/health` com `{"ok": true, "instancia": <hostname>}`.

- [ ] **Step 1: Testes que falham.** Porte `config.test.ts`, `cliente.test.ts`, `esquema.test.ts`, `isolamento.test.ts`, `url-teste.test.ts`, `preparar.test.ts` e `health.test.ts`. Acrescente:

```python
async def test_migrar_banco_vazio_e_repetir(banco_vazio):
    assert await migrar(banco_vazio) == 9
    assert await migrar(banco_vazio) == 0

async def test_migrar_respeita_o_registro_do_drizzle(banco_migrado_pelo_drizzle):
    assert await migrar(banco_migrado_pelo_drizzle) == 0

async def test_validacao_nao_repete_o_valor(cliente):  # rota de teste com corpo Pydantic
    r = await cliente.post("/teste", json={"numero": "SEGREDO"})
    assert r.status_code == 400 and "SEGREDO" not in r.text
```

- [ ] **Step 2: Ver falhar.** `uv run pytest tests/test_migrar.py tests/test_config.py -v`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Migração: compara `created_at` com `when` do registro, divide por `--> statement-breakpoint`, aplica tudo em uma transação e grava `hash` (SHA-256 do arquivo) e `created_at`. Após migrar, prepara chaves e senha do `criarce_app`, como `preparar.ts`. O comando segura `pg_advisory_lock`, para execuções simultâneas.
- [ ] **Step 4: Ver passar.** `uv run pytest`. Esperado: PASS. No CI, o banco migrado pelo Drizzle é criado por `npx drizzle-kit migrate`.
- [ ] **Step 5: Commit.** `feat(api): configuração, banco e migrações em Python`

### Task 3: login e Bearer

**Files:**
- Create: `backend/src/criarce/login/{sessoes,bearer,cookies,google,codigos,senhas,usuarios,email,rotas,dependencias}.py`
- Test: `backend/tests/login/`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces: `emitir_token(acesso, segredo, agora) -> str`, `ler_token(token, segredo, agora) -> Acesso | None`, `Acesso(usuario_id: UUID, sessao_hash: str)`.
- Produces: dependência `AcessoAtual`, usada por toda rota de `/api/` que exige login: `Acesso`, `None` com o login desativado, ou 401 `{"erro": "Entre para continuar."}` com `WWW-Authenticate: Bearer`.
- Produces: `GET /auth/google`, `GET /auth/google/callback`, `POST /auth/{logout,email,email/verificar,senha,token}`. `POST /auth/token` devolve 204 com o login desativado.

- [ ] **Step 1: Testes que falham.** Porte `com-usuario`, `cookies`, `pkce`, `rotas`, `rotas-email`, `sessoes` e `usuarios`. Nos casos de `/api/`, o cookie dá lugar ao Bearer obtido em `/auth/token`. Acrescente:

```python
async def test_troca_cookie_por_bearer(cliente, sessao_ana):
    r = await cliente.post("/auth/token", headers={"origin": ORIGEM}, cookies=sessao_ana)
    assert r.json() == {"access_token": ANY, "token_type": "bearer", "expires_in": 600}
    assert r.headers["cache-control"] == "no-store"

async def test_token_sem_origem_do_app_e_recusado(cliente, sessao_ana):
    assert (await cliente.post("/auth/token", cookies=sessao_ana)).status_code == 403

async def test_cookie_sozinho_nao_abre_a_api(cliente, sessao_ana):
    assert (await cliente.get("/api/eu-teste", cookies=sessao_ana)).status_code == 401

async def test_sair_invalida_o_bearer_na_hora(cliente, sessao_ana, bearer_ana):
    await cliente.post("/auth/logout", headers={"origin": ORIGEM}, cookies=sessao_ana)
    assert (await cliente.get("/api/eu-teste", headers=bearer_ana)).status_code == 401

@pytest.mark.parametrize("token", [vencido, assinado_com_outra_chave, alg_none, sem_sid, outra_audiencia, assinado_com_session_secret_puro])
async def test_bearer_invalido(cliente, token): ...  # 401 em todos
```

- [ ] **Step 2: Ver falhar.** `uv run pytest tests/login -v`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
  - JWT conforme a seção 3 da especificação, com `algorithms=["HS256"]` fixo e `exp`, `aud`, `iss`, `sub` e `sid` obrigatórios.
  - Os SQLs de `codigos.ts`, `senhas.ts`, `usuarios.ts` e `sessoes.ts` são levados como estão, inclusive a contagem da tentativa antes da comparação.
  - Nome e atributos do cookie não mudam: quem está conectado continua conectado.
  - Cookie duplicado é recusado: leia o cabeçalho bruto, porque `request.cookies` fica com o último.
  - Google e Resend por `httpx`, 8 s, com o cliente injetado nos testes. Regra de e-mail: a expressão regular do `z.email()`.
- [ ] **Step 4: Ver passar.** `uv run pytest`. Esperado: PASS.
- [ ] **Step 5: Commit.** `feat(api): login e token Bearer de curta duração`

### Task 4: schema do plano com paridade

**Files:**
- Create: `backend/src/criarce/planos/schema.py`, `backend/tests/test_paridade.py`, `backend/tests/paridade/planos.json`, `scripts/gerar-paridade.ts`
- Modify: `.github/workflows/ci.yml` (regerar e `git diff --exit-code backend/tests/paridade`)

**Interfaces:**
- Produces: `Plano`, `SECOES: dict[str, TypeAdapter]` com as 8 seções e `avaliacoes`, `plano_padrao(nome) -> Plano`, `resumo_do_plano`, `id_valido`, `agora_iso()`, `proxima_atualizacao(anterior)`.
- Produces, no JSON: `[{ "nome", "secao", "entrada", "valido", "saida" }]`, em que `saida` é o resultado do Zod.

- [ ] **Step 1: Gerar os casos.** Para cada seção: `{}`; todos os campos preenchidos; campo desconhecido na raiz e aninhado; `null` em texto; tipo trocado. Para cada lista: um item `{}`, o máximo e o máximo mais um. Para cada enum: valor fora da lista. Mais: os quatro regimes, regime sem `tipo`, estágio `"NA"`, listas de sazonalidade com 11 e 13 itens, inteiro `10.0`, `10.5`, `"10"`, `true` e `9007199254740993`, fração `1.0001`, negativo, data `2026-1-5` e o plano de `criar-plano-exemplo.mjs`. `dataInicio` é fixada nos casos em que o padrão seria o dia atual.
- [ ] **Step 2: Teste que falha.**

```python
@pytest.mark.parametrize("caso", CASOS, ids=lambda c: c["nome"])
def test_paridade_com_o_zod(caso):
    if not caso["valido"]:
        with pytest.raises(ValidationError):
            SECOES[caso["secao"]].validate_python(caso["entrada"])
        return
    assert serializar(SECOES[caso["secao"]].validate_python(caso["entrada"])) == caso["saida"]

@pytest.mark.parametrize("corpo", ["", "{", "NaN", '{"taxa": Infinity}'])
def test_corpo_json_invalido(corpo): ...  # ler_json lança JsonInvalido
```

- [ ] **Step 3: Ver falhar.** `uv run pytest tests/test_paridade.py -v`. Esperado: FAIL.
- [ ] **Step 4: Implementar.** Modelos estritos, `extra="ignore"` e nomes de campo iguais aos do JSON, em camelCase, sem alias. Inteiro é um tipo próprio que aceita `10.0` e recusa `10.5`, booleano e valor acima de `2**53 - 1`. Regime é união discriminada por `tipo`.
- [ ] **Step 5: Ver passar.** `uv run pytest tests/test_paridade.py`. Esperado: PASS. Mude um limite no Zod sem regerar e confirme que o CI local reprova; desfaça.
- [ ] **Step 6: Commit.** `feat(api): schema do plano em Pydantic com paridade testada`

### Task 5: planos e idempotência

**Files:**
- Create: `backend/src/criarce/{idempotencia,portfolio}.py`, `backend/src/criarce/seguranca/conta.py`, `backend/src/criarce/planos/{repositorio,rotas}.py`
- Test: `backend/tests/{test_conta,test_idempotencia,test_repositorio,test_rotas_planos,test_portfolio}.py`

**Interfaces:**
- Consumes: Tasks 1 a 4.
- Produces: `abrir_conta(pool, chaves, acesso) -> Conta`, `conferir_chave_mestra(pool, chaves)`, `executar(pool, conta, pedido, efeito) -> Resultado`, `auditar_recusa(...)`, `RepositorioPlanos(pool, chaves, acesso)` com `listar`, `obter`, `criar`, `salvar_secao`, `recusar`.
- Produces: `GET` e `POST /api/plans`, `GET /api/plans/{id}`, `PATCH /api/plans/{id}/sections/{section}`.
- Produces: `GET /api/entrada`, pública: `{ "comEmail": bool, "startups": [{ "nome", "segmento", "descricao", "arquivo" }] }`. Banco fora do ar: 503.

- [ ] **Step 1: Testes que falham.** Porte `conta`, `executor`, `contrato-repositorio`, `plan-repository-sql`, `repositorio-padrao`, `plans` e `portfolio`. Os casos do repositório em arquivo ficam de fora. Acrescente: envelope gravado pelo TypeScript é lido e regravado; 20 gravações simultâneas em seções diferentes do mesmo plano preservam todas; corpo inválido devolve 400 com `issues` sem o valor recebido e deixa o plano como estava.
- [ ] **Step 2: Ver falhar.** `uv run pytest tests/test_repositorio.py tests/test_idempotencia.py -v`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Mesma ordem de travas, estados e auditoria do executor atual. Conexão obtida uma vez por transação: pedir outra dentro dela pode travar o pool. A recusa desfaz o efeito com savepoint (`conn.transaction()` aninhada).
- [ ] **Step 4: Ver passar.** `uv run pytest`. Esperado: PASS.
- [ ] **Step 5: Commit.** `feat(api): planos cifrados e gravação idempotente`

### Task 6: comandos de operação e imagem

**Files:**
- Create: `backend/src/criarce/operacao/{legados,importar,vincular}.py`, `backend/Dockerfile`, `backend/.dockerignore`
- Test: `backend/tests/operacao/`

**Interfaces:**
- Produces: `python -m criarce.operacao migrar | importar [e-mail] | vincular <e-mail> <id>`, com as mensagens e códigos de saída atuais. `migrar` também converte planos das tabelas antigas, como hoje.
- Produces: imagem com usuário de UID 1000, o dono do volume `criarce-chaves`, porta 8000, `AMBIENTE=producao`, `--no-access-log` e healthcheck em `/api/health`.

- [ ] **Step 1: Testes que falham.** Porte `migrar-json-para-sql`, `migrar-legados` e `preparar-seguranca`.
- [ ] **Step 2: Ver falhar.** `uv run pytest tests/operacao -v`. Esperado: FAIL.
- [ ] **Step 3: Implementar** os três comandos e a imagem.
- [ ] **Step 4: Ver passar.** `uv run pytest`, `docker build backend` e a imagem sem `GOOGLE_CLIENT_ID`, que deve sair com código 1 e citar `GOOGLE_CLIENT_ID: ausente`.
- [ ] **Step 5: Commit e PR 1.** `feat(api): comandos de operação e imagem`. O merge depende da palavra do usuário.

---

## PR 2: troca

### Task 7: interface com Bearer

**Files:**
- Create: `src/lib/api.ts`, `src/lib/config-web.ts`, `src/lib/__tests__/{api,config-web}.test.ts`
- Modify: `src/features/plano/cliente-planos.ts`, `src/features/plano/hooks.ts`, `src/proxy.ts`, `src/instrumentation.ts`, `src/app/entrar/page.tsx`, `next.config.ts`
- Create: `src/features/entrada/dados-entrada.ts`, no lugar de `portfolioDaEntrada`

**Interfaces:**
- Consumes: `POST /auth/token`, `GET /api/entrada`.
- Produces: `fetchApi(url: string, init?: RequestInit): Promise<Response>`; `renovarToken(): Promise<void>`; `manterToken(): () => void`, que agenda a renovação enquanto um plano está aberto; `SessaoExpiradaError`, movida para `src/lib/api.ts`.
- Produces: `lerConfigWeb(env): { appUrl: string; apiUrl: string; cookieSeguro: boolean; loginAtivo: boolean }`. Variáveis: `API_URL`, `APP_FRONTEND_URL`, `AUTH_DESATIVADA`.
- Produces: `dadosDaEntrada(): Promise<{ comEmail: boolean; startups: readonly StartupPortfolio[] }>`, com 2 s de limite. Na falha, a lista padrão e `comEmail: false`.

- [ ] **Step 1: Testes que falham**, com `fetch` simulado e relógio falso.

```ts
it("pede o token uma vez e o envia em todos os pedidos")
it("cinco pedidos com 401 simultâneo geram uma renovação e uma repetição cada")
it("a repetição leva a mesma idempotency-key e o mesmo corpo")
it("segundo 401 lança SessaoExpiradaError, sem terceira tentativa")
it("falha de rede ou 503 em /auth/token não é sessão expirada")
it("204 em /auth/token segue sem Authorization")
it("com token válido, o envio com keepalive chama fetch de forma síncrona")
it("renova um minuto antes de vencer e ao voltar para a aba")
it("o token não aparece em localStorage nem em sessionStorage")
```

  Em `cliente-planos` e `autosave`, os testes atuais continuam valendo com o Bearer. Novo caso: relógio avançado 8 horas com texto não salvo; o autosave renova, grava e a seção sai de `dirty`.
- [ ] **Step 2: Ver falhar.** `npx vitest run --dir src api config-web`. Esperado: FAIL.
- [ ] **Step 3: Implementar.** O caso síncrono é o do fechamento da aba: com `await` antes do `fetch`, o navegador pode encerrar a página sem enviar. `next.config.ts` ganha `rewrites` de `/api/:path*` e `/auth/:path*` para `API_URL`, usados em desenvolvimento; na stack, o Nginx chega antes. A demonstração não usa `fetchApi`.
- [ ] **Step 4: Ver passar.** `npx vitest run --dir src`, `npm run typecheck`, `npm run lint`, `npm run build` e a exportação do `pages.yml`. Esperado: PASS e zero erros.
- [ ] **Step 5: Commit.** `feat: interface consome a API com Bearer`

### Task 8: Nginx, Compose, CI e uso local

**Files:**
- Create: `src/app/saude/route.ts`, healthcheck do Next.js
- Modify: `docker-compose.yml`, `docker/nginx.conf`, `Dockerfile`, `scripts/smoke-stack.sh`, `scripts/criar-plano-exemplo.mjs`, `.env.example`, `.github/workflows/ci.yml`, `package.json`, `.claude/launch.json`

**Interfaces:**
- Produces: serviço `api` com 3 réplicas, porta interna 8000, segredos e `criarce-chaves` somente leitura; `app` (Next.js) com 2 réplicas e só as variáveis de `lerConfigWeb`; `migrar` com a imagem da API.
- Produces: Nginx com `upstream api`; `/api/` e `/auth/` vão para ele. O bloco de `/auth/google/callback` mantém todas as proteções e muda só o destino.
- Produces: `npm run dev:api`, que roda Uvicorn com recarga em `127.0.0.1:8000`.

- [ ] **Step 1: Smoke que falha.** O script obtém o Bearer em `/auth/token` e o usa nos passos de planos. Novas conferências: cookie sozinho em `/api/plans` dá 401; Bearer após sair dá 401; `X-Upstream` de `/api/health` difere do de `/entrar`; `docker compose exec app env` não contém `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `RESEND_API_KEY` nem `DATABASE_URL`; o login no banco é `criarce_app` com `application_name = 'criarce-api'`.
- [ ] **Step 2: Ver falhar.** Stack `criarce-teste` com a configuração atual. Esperado: FALHOU em `/auth/token`.
- [ ] **Step 3: Implementar.** O Nginx regrava o cabeçalho `Host` como hoje, e a API não confia em `X-Forwarded-*` para decidir origem: ela usa `APP_FRONTEND_URL`.
- [ ] **Step 4: Ver passar.** `docker compose -p criarce-teste up -d --build --wait` e o smoke, duas vezes. Registre a memória com `docker stats --no-stream`. Derrube com `down -v`.
- [ ] **Step 5: Commit.** `feat: Nginx e Compose servem a API FastAPI`

### Task 9: ensaio da troca e da volta

**Files:**
- Modify: `README.md`; Create: `docs/troca-backend.md`, roteiro de troca e volta

- [ ] **Step 1: Ensaio com dados fictícios.** Em `criarce-teste`: suba a versão atual (`f7bbe4a` ou a `main` vigente), crie conta com senha, sessão aberta e plano; troque para esta branch com o mesmo volume. A sessão continua, o plano abre e uma seção é gravada. Volte à versão anterior: a gravação feita pela API aparece. Registre os resultados no roteiro.
- [ ] **Step 2: Navegador.** Em 1440 px e 375 px: entrar por senha, criar plano, editar, recarregar, sair em outra aba e ver o aviso de sessão com o texto preservado. Login com Google: depende da conta do usuário, feito por ele.
- [ ] **Step 3: Verificação completa.** Suítes Python e TypeScript, lint, tipos, build, exportação estática e smoke. Esperado: saída 0.
- [ ] **Step 4: Commit e PR 2.** `docs: troca do backend para FastAPI`. Merge e implantação só com a palavra do usuário, após backup do banco e do volume `criarce-chaves`. O `build-local.bat`, fora do repositório, é ajustado na mesma ocasião, com autorização, para subir a stack Docker.

---

## PR 3: limpeza

### Task 10: remover o backend TypeScript

Substituída pelas Tasks 2 e 3 de `docs/superpowers/plans/2026-12-23-limpeza-orfaos.md`.

Só começa quando o usuário confirmar que a versão nova está estável. Depois dela, voltar exige restaurar o código pelo Git; os dados continuam compatíveis.

**Files:**
- Delete: `src/server/`, `src/app/api/`, `src/app/auth/`, `drizzle/`, `drizzle.config.ts`, `scripts/{preparar-seguranca,migrar-json-para-sql,vincular-plano,gerar-vetores,gerar-gravacao}.ts`
- Modify: `package.json` (saem `drizzle-orm`, `drizzle-kit`, `postgres`, `resend`, `@electric-sql/pglite` e os scripts `db:*`), `.github/workflows/ci.yml` (sai `contrato-postgres`), `README.md`, `.env.example`

- [ ] **Step 1: Conferir a cobertura.** Compare as tabelas de testes portados das Tasks 1 a 6 com `git grep -c` nos testes que serão apagados. Todo caso tem par ou motivo.
- [ ] **Step 2: Remover** e confirmar que `git grep -n "@/server/"` não devolve nada. `gerar-paridade.ts` fica: o Zod continua no navegador.
- [ ] **Step 3: Verificação completa**, como na Task 9, Step 3.
- [ ] **Step 4: Commit e PR 3.** `refactor: remove o backend TypeScript`
