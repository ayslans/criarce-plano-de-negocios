# Limpeza de órfãos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** retirar do repositório o que não é mais usado, sem mudar o que a pessoa vê e sem perder planos.

**Architecture:** três PRs em sequência. O primeiro retira sobras pequenas e pode começar já. O segundo remove o backend TypeScript, substituído pela FastAPI. O terceiro deixa de guardar os tokens do Google, que ninguém lê.

**Tech Stack:** Next.js 16.5, React 19, Tailwind 4, Vitest; Python 3.12, uv, FastAPI, asyncpg, pytest, ruff, mypy; PostgreSQL 17.

**Spec:** a auditoria de 23/12/2026 sobre `bda9442`, resumida abaixo. O PR 2 detalha e substitui a Task 10 de `docs/superpowers/plans/2026-12-22-backend-fastapi.md`.

## O que a auditoria encontrou

| # | Achado | Destino |
| --- | --- | --- |
| 1 | Rotas em `src/app/api` e `src/app/auth` que não recebem pedidos | Task 3 |
| 2 | Backend TypeScript duplicado: `src/server`, `drizzle/`, cinco scripts | Tasks 2 e 3 |
| 3 | Tokens do Google gravados em `oauth_accounts` e nunca lidos | Task 4 |
| 4 | Dependências `shadcn` e `tw-animate-css` sem uso | Task 1 |
| 5 | `assets/logo-criarce-original.webp`, idêntico byte a byte a `public/logo-criarce.webp` | Task 1 |
| 6 | `listarPortfolio` e `portfolioDaEntrada` só usados em teste | Task 3, com a pasta inteira |
| 7 | Variáveis e classe CSS sem uso | Task 1 |
| 8 | Tabela `entities.dedup_candidates` sem leitura nem escrita | **Fica.** A seção 6.1 da política de idempotência a prevê |

## Global Constraints

- Leia `AGENTS.md`. Antes de escrever código Next.js, leia o guia em `node_modules/next/dist/docs/`.
- Textos, erros e commits em pt-BR, sem travessão, com "IA" e nunca "AI". Early returns, ternário só em linha única. TypeScript sem `any`; Python com `mypy --strict`.
- Nunca leia o `.env`. Repositório público: chaves e e-mails de teste são fictícios (`@exemplo.com`).
- Não toque nos containers nem nos volumes do projeto Docker `criarce`, que têm dados reais. Testes usam o container descartável abaixo.
- Não use `git stash` sem etiqueta nem entre na pasta principal do projeto.
- `src/app/saude/route.ts` fica: é a verificação de saúde do container do Next.js.
- A `main` está bloqueada. Abrir PR e fazer merge dependem da palavra do usuário, a cada vez.
- Commits terminam com a linha `Co-Authored-By` definida na sessão.

## Review Focus

1. **Banco em uso, já com nove migrações e contas do Google:** a décima se aplica sozinha, e o vínculo da pessoa continua. Teste na Task 4.
2. **`.env` que ainda tem `TOKEN_ENCRYPTION_KEY`, mesmo com valor inválido:** a API inicia. Teste na Task 4.
3. **Pessoa que já entrou pelo Google e entra de novo:** mesmo usuário, sem duplicar. Teste na Task 4.
4. **Plano gravado pela versão TypeScript:** continua abrindo. Os vetores `typescript.json` e `gravacao.json` ficam, com os testes atuais. Conferido na Task 3.
5. **`npm run db:*` no computador de quem desenvolve:** mesmos nomes, mesma pasta `data/chaves`. Conferido na Task 2.

## Execução com subagentes

- Um subagente por tarefa, **um de cada vez** e no mesmo worktree: as tarefas dividem `package.json`, `README.md` e `ci.yml`. Depois de cada uma, um revisor novo confere o diff.
- Cada PR nasce de `origin/main` atualizada, em branch própria, e termina com uma revisão do branch inteiro.

| PR | Branch | Tarefas | Quando começa |
| --- | --- | --- | --- |
| 1 | `chore/orfaos-pequenos` | 1 | Após a revisão deste plano |
| 2 | `refactor/remove-backend-typescript` | 2 e 3 | Quando o usuário confirmar que a stack em uso já é a FastAPI e está estável |
| 3 | `refactor/sem-tokens-do-google` | 4 | Após o merge do PR 2 e um "sim" do usuário para apagar os tokens |

**Verificação TypeScript**, na raiz: `npm run lint`, `npm run typecheck`, `npm run test` e `npm run build`. Todos com saída 0.

**Verificação Python**, em `backend/`: `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`. Todos com saída 0. No Windows, defina antes `$env:UV_PROJECT_ENVIRONMENT = "$env:TEMP\criarce-venv"`. O banco de teste é um container à parte (com o Docker no WSL, rode por ele):

```bash
docker run -d --rm --name criarce-teste-pg -p 55432:5432 -e POSTGRES_USER=criarce -e POSTGRES_PASSWORD=criarce -e POSTGRES_DB=criarce_test pgvector/pgvector:pg17
```

Ao terminar: `docker stop criarce-teste-pg`.

---

## PR 1: sobras pequenas

### Task 1: dependências, logo duplicado e CSS sem uso

**Files:**
- Modify: `package.json`, `package-lock.json`, `src/app/globals.css`, `docs/tokens.json`
- Delete: `assets/logo-criarce-original.webp`

- [ ] **Step 1: Confirmar que nada usa.** Nenhum destes comandos pode devolver linha:

```bash
git grep -nE "from ['\"]shadcn|animate-(in|out)|(fade|zoom|slide|spin|blur)-(in|out)|fill-mode-" -- src
git grep -nE "var\(--dur-|rounded-pilula|radius-pilula\)" -- src
git grep -nE "brilho-marco" -- "src/**/*.tsx"
```

- [ ] **Step 2: Remover as dependências.** `npm uninstall shadcn tw-animate-css` e apague a linha `@import "tw-animate-css";` de `globals.css`. `components.json` fica: `npx shadcn` o usa quando preciso.
- [ ] **Step 3: Remover o CSS.** Em `globals.css`: `--dur-150`, `--dur-300`, `--dur-500`, `--dur-700`, `--brilho-marco`, `--radius-pilula` e a classe `.brilho-marco`. Em `docs/tokens.json`: só `movimento.brilhoMarco`. As durações e a pílula continuam no JSON, porque o desenho as aplica por classes do Tailwind.
- [ ] **Step 4: Remover o logo duplicado.** `git rm assets/logo-criarce-original.webp`.
- [ ] **Step 5: Verificar.** Verificação TypeScript, e a exportação estática com `$env:GITHUB_PAGES = "1"; npx next build`, em um terminal à parte. No navegador, em 1440 px e 375 px, nos dois temas: a entrada, o menu móvel, uma orientação aberta e a lista de planos aparecem como antes.
- [ ] **Step 6: Commit.** `chore: remove dependências, estilos e logo sem uso`

---

## PR 2: remover o backend TypeScript

Depois deste PR, a volta descrita em `docs/troca-backend.md` continua possível: ela usa o commit `ed3f192`, e os dados seguem compatíveis.

### Task 2: comandos e testes Python sem depender do Node

**Files:**
- Modify: `package.json`, `backend/tests/conftest.py`, `backend/tests/test_migrar.py`, `backend/tests/operacao/test_legados.py`, `.github/workflows/ci.yml`, `README.md`, `.env.example`

**Interfaces:**
- Consumes: `python -m criarce.operacao migrar | importar [e-mail] | vincular <e-mail> <id>`, que já existe.
- Produces: `npm run db:migrar`, `db:importar` e `db:vincular` rodando em Python. `db:gerar` deixa de existir.

A Task 10 original retirava os comandos `db:*`. Aqui os nomes ficam e apontam para o Python, o que preserva o README e o hábito de quem desenvolve.

- [ ] **Step 1: Trocar os scripts** em `package.json` e apagar `db:gerar`:

```json
"db:migrar": "uv run --project backend python -m criarce.operacao migrar",
"db:importar": "uv run --project backend python -m criarce.operacao importar",
"db:vincular": "uv run --project backend python -m criarce.operacao vincular"
```

- [ ] **Step 2: Conferir os comandos.** Crie `criarce_comandos_test` no container de teste. Com `DATABASE_URL` apontando para ele e `CHAVES_DIR` em uma pasta temporária, rode `npm run db:migrar` duas vezes. Esperado: `Migrações aplicadas: 9.` e depois `Migrações aplicadas: 0.`. Rode `npm run db:vincular -- pessoa@exemplo.com x`. Esperado: saída 1 com `Nenhum usuário com esse e-mail`. Confirme que, sem `CHAVES_DIR`, `dir_chaves()` resolve para `data/chaves` na raiz, sem executar o comando contra outro banco.
- [ ] **Step 3: Trocar o teste das duas pastas.** Em `test_migrar.py`, `test_as_migracoes_do_drizzle_sao_iguais_nas_duas_pastas` dá lugar a:

```python
def test_todo_sql_esta_no_registro_e_na_ordem() -> None:
    entradas = json.loads((MIGRACOES / "meta" / "_journal.json").read_text(encoding="utf-8"))["entries"]
    assert [e["tag"] for e in entradas] == sorted(sql.stem for sql in MIGRACOES.glob("*.sql"))
    datas = [e["when"] for e in entradas]
    assert datas == sorted(set(datas))
```

- [ ] **Step 4: Remover os testes que chamam o Node:** `test_migrar_respeita_o_registro_do_drizzle`, a fixture `banco_migrado_pelo_drizzle` e `test_o_typescript_e_o_python_reconhecem_as_conversoes_um_do_outro`, com os imports que sobrarem. Eles provavam a troca de um backend pelo outro, já concluída.
- [ ] **Step 5: CI.** No job `backend`, saem o comentário sobre o drizzle-kit, o `setup-node` e o `npm ci`.
- [ ] **Step 6: Documentação.** No README, a linha de `db:gerar` vira a instrução de criar `backend/migracoes/NNNN_nome.sql` e a entrada correspondente em `meta/_journal.json`, com `when` maior que o da anterior. A frase que chama os comandos do container de "os mesmos em Python" e a descrição de `backend/migracoes/` como cópia são ajustadas.
- [ ] **Step 7: Verificar.** Verificação Python. `git grep -nE "npx|drizzle-kit" -- backend` não devolve nada.
- [ ] **Step 8: Commit.** `refactor: comandos db e testes da API dispensam o Node`

### Task 3: apagar o código TypeScript do servidor

**Files:**
- Delete: `src/server/`, `src/app/api/`, `src/app/auth/`, `drizzle/`, `drizzle.config.ts`, `scripts/{preparar-seguranca,migrar-json-para-sql,vincular-plano,gerar-vetores,gerar-gravacao}.ts`, `backend/tests/{gerar_vetores,gerar_gravacao}.py`, `backend/tests/vetores/{python,gravacao-python}.json`
- Modify: `package.json`, `package-lock.json`, `.github/workflows/ci.yml`, `next.config.ts`, `vitest.config.ts`, `src/features/plano/secoes-salvaveis.ts`, comentários em `backend/src/criarce/`, `README.md`

**Interfaces:**
- Consumes: Task 2, sem a qual `db:*` e a suíte Python param de funcionar.

- [ ] **Step 1: Conferir a cobertura antes de apagar.** São 29 arquivos de teste TypeScript. Monte a tabela "caso TypeScript, teste Python equivalente ou motivo para não ter" e coloque-a na descrição do PR. Caso sem par e sem motivo: porte-o para `backend/tests/` antes de seguir. Os motivos aceitos são "só existia no TypeScript" (PGlite, Zod no servidor, `plan-repository` em arquivo) e "provava a compatibilidade entre os dois backends".
- [ ] **Step 2: Apagar** os arquivos listados. Ficam `gerar-paridade.ts`, `backend/tests/paridade/`, `typescript.json` e `gravacao.json`: os dois últimos provam que o que o TypeScript gravou continua abrindo.
- [ ] **Step 3: Remover as dependências.** `npm uninstall drizzle-orm drizzle-kit postgres resend @electric-sql/pglite`. `tsx` fica, por causa do `gerar-paridade.ts`.
- [ ] **Step 4: Remover o que ficou órfão.** Em `secoes-salvaveis.ts`: `secaoSalvavel` e `idValido`. A API já valida os dois em Python. Em `vitest.config.ts`: `hookTimeout` e o comentário do PGlite. Em `next.config.ts`: do comentário de `API_URL`, sai a frase sobre rotas que ainda existem em `src/app`.
- [ ] **Step 5: CI.** Saem o job `contrato-postgres`, o passo "Vetores de compatibilidade com o Python" e o `PLANS_DIR` do Build. O passo da paridade fica.
- [ ] **Step 6: Comentários e documentação.** Em `backend/src/criarce/`, retire das docstrings as menções a arquivos `.ts` apagados (`git grep -nE "\.ts\b" -- backend/src`; fica a de `startups-portfolio.ts`). No README: seção **Testes** sem PGlite, `contrato-postgres` e `npx vitest run src/server`; árvore de pastas sem `server/` e sem `api/`.
- [ ] **Step 7: Verificar.** Verificações TypeScript e Python, exportação estática e:

```bash
git grep -nE "@/server|src/server|drizzle-|pglite" -- . ':!docs/superpowers' ':!package-lock.json'
npx tsx scripts/gerar-paridade.ts && git diff --exit-code backend/tests/paridade
```

Esperado: a primeira linha não devolve nada, e a segunda termina com saída 0. `src/app/saude/route.ts` ainda existe. O job `stack` do CI, com o smoke, precisa passar no PR.
- [ ] **Step 8: Commit.** `refactor: remove o backend TypeScript`

---

## PR 3: não guardar os tokens do Google

O token de acesso serve só para buscar o perfil durante o login. Depois disso, fica cifrado no banco sem uso. Sem ele, sai também um segredo da configuração.

**Efeitos que exigem o "sim" do usuário:**
- As quatro colunas são apagadas do banco, sem retorno. Ninguém perde acesso: o login não depende delas.
- A volta para `ed3f192` deixa de aceitar o login com Google, porque aquela versão grava nessas colunas. Por isso este PR é o último.

### Task 4: login sem gravar tokens, e migração que apaga as colunas

**Files:**
- Create: `backend/migracoes/0009_remove_tokens_google.sql`
- Modify: `backend/migracoes/meta/_journal.json`, `backend/src/criarce/config.py`, `backend/src/criarce/login/{cripto,google,rotas,usuarios}.py`, `docker-compose.yml`, `.env.example`, `.github/workflows/ci.yml`, `scripts/smoke-stack.sh`, `README.md`, `docs/troca-backend.md`
- Test: `backend/tests/{conftest,test_banco,test_config,test_isolamento,test_migrar,test_vetores}.py`, `backend/tests/login/{test_rotas,test_usuarios}.py`, `backend/tests/vetores/typescript.json`

**Interfaces:**
- Produces: `LoginGoogle(sub: str, email: str, nome: str | None, avatar_url: str | None)`; `gravar_login_google(pool: Pool, login: LoginGoogle) -> UUID`; `ConfigLogin` sem `chave_tokens`; `cripto.py` só com `hash_token(token: str) -> str`.

- [ ] **Step 1: Testes que falham.** Em `test_migrar.py`:

```python
async def test_banco_com_contas_do_google_perde_os_tokens_e_mantem_o_vinculo(
    banco_vazio: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    antigas = tmp_path / "migracoes"
    shutil.copytree(MIGRACOES, antigas)
    registro = antigas / "meta" / "_journal.json"
    dados = json.loads(registro.read_text(encoding="utf-8"))
    registro.write_text(json.dumps({**dados, "entries": dados["entries"][:9]}), encoding="utf-8")
    with monkeypatch.context() as m:
        m.setattr("criarce.operacao.migrar.MIGRACOES", antigas)
        assert await migrar(banco_vazio) == 9

    con = await asyncpg.connect(banco_vazio)
    try:
        await con.execute(
            "with u as (insert into users (email, email_verified) values ('ana@exemplo.com', true) returning id)"
            " insert into oauth_accounts (user_id, provider, provider_account_id, access_token_encrypted, scope)"
            " select id, 'google', 'sub-1', 'cifrado', 'openid' from u"
        )
        assert await migrar(banco_vazio) == 1
        (conta,) = await con.fetch("select * from oauth_accounts")
        assert conta["provider_account_id"] == "sub-1"
        assert set(conta.keys()) == {
            "id", "user_id", "provider", "provider_account_id", "created_at", "updated_at",
        }
    finally:
        await con.close()
```

Em `test_config.py`, tire `TOKEN_ENCRYPTION_KEY` de `VALIDO` e das asserções (o caso de valor inválido passa a usar `SESSION_SECRET`, com a mensagem `precisa ter ao menos 32 caracteres`), e acrescente:

```python
def test_ignora_a_chave_de_tokens_que_ficou_no_env() -> None:
    assert ler_config({**VALIDO, "TOKEN_ENCRYPTION_KEY": "curta"}).login
```

Em `test_usuarios.py`, os dois testes de tokens dão lugar a `test_login_seguinte_nao_duplica`: dois `gravar_login_google(pool, LOGIN)` devolvem o mesmo id, com um usuário e um vínculo. Em `test_rotas.py`, o login completo confere `provider_account_id == "sub-1"` no lugar do token decifrado, e sai o caso `validade que não é número`. O caso `token com surrogate solto` fica. Em `test_isolamento.py`, saem as quatro colunas. Nas contagens de `test_migrar.py`, `9` vira `10` e `[0, 9]` vira `[0, 10]`.

- [ ] **Step 2: Ver falhar.** `uv run pytest tests/test_migrar.py tests/test_config.py tests/login`. Esperado: FAIL nas contagens, na configuração e nas assinaturas.
- [ ] **Step 3: Migração.** A entrada no registro tem `idx` 9, `version` `"7"`, `when` 1798000000000, `tag` `0009_remove_tokens_google` e `breakpoints` true. O SQL:

```sql
ALTER TABLE "oauth_accounts"
	DROP COLUMN "access_token_encrypted",
	DROP COLUMN "refresh_token_encrypted",
	DROP COLUMN "token_expires_at",
	DROP COLUMN "scope";
```

- [ ] **Step 4: Código.** Aplique as assinaturas de **Produces**. `_Tokens` fica só com `access_token` e continua ignorando os demais campos da resposta do Google. O upsert de `oauth_accounts` atualiza só `updated_at` no conflito e segue com `returning user_id`: é ele que resolve os primeiros logins simultâneos. Saem `cifrar`, `decifrar`, os testes deles em `test_vetores.py` e a chave `tokenCifrado` de `typescript.json`.
- [ ] **Step 5: Configuração e documentação.** Retire `TOKEN_ENCRYPTION_KEY` de `config.py`, `docker-compose.yml`, `.env.example`, `ci.yml`, `smoke-stack.sh`, `conftest.py`, `test_banco.py` e README. No README, `oauth_accounts` passa a guardar só o vínculo. Em `docs/troca-backend.md`, a seção **Volta** ganha o aviso de que, após a migração `0009`, a versão anterior só aceita login por e-mail.
- [ ] **Step 6: Ver passar.** Verificação Python. `git grep -nE "TOKEN_ENCRYPTION_KEY|chave_tokens|token_encrypted" -- . ':!docs/superpowers' ':!backend/migracoes'` devolve só o teste do Step 1 em `test_config.py` e o `insert` de `test_migrar.py`.
- [ ] **Step 7: Commit.** `feat: login com Google deixa de guardar tokens`

**Ao implantar, com a palavra do usuário:** faça o backup do banco e das chaves descrito no README. O login com Google pode falhar por alguns segundos, entre a migração e a troca das réplicas da API. A linha `TOKEN_ENCRYPTION_KEY` do `.env` só deve ser apagada pelo usuário quando a volta não interessar mais: a versão anterior não inicia o login sem ela.

## Fora deste plano

- Cerca de 50 `export` desnecessários: não pesam no app nem confundem quem lê.
- As tabelas antigas (`planos`, `plano_secoes` e outras): guardam dados em texto claro, e o README já descreve quando e como o usuário as esvazia.
