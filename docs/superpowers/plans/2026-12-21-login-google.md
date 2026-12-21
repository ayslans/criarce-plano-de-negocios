# Login com Google e planos por usuário: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** trocar a entrada de demonstração por login com Google (Authorization Code com PKCE), com usuários, vínculos e sessões no PostgreSQL, e fazer cada plano pertencer a quem o criou.

**Architecture:** Route Handlers em `src/app/auth/*` falam com módulos pequenos em `src/server/auth/`. A sessão é um token opaco em cookie `HttpOnly`, com só o hash no banco, para valer nas três réplicas e poder ser revogada. A API de planos exige sessão e usa um `PlanRepository` já limitado ao dono; `src/proxy.ts` só evita abrir as telas sem cookie.

**Tech Stack:** Next.js 16.5 (App Router, `proxy.ts`, `instrumentation.ts`), Drizzle 0.45, PostgreSQL 17, `node:crypto`, zod 4, Vitest com PGlite. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-21-oauth-google-postgresql.md`

## Requisitos verificados no projeto

| Requisito da spec | Situação atual | Consequência no plano |
| --- | --- | --- |
| PostgreSQL 13+ e migrations | PG 17 e Drizzle; serviço `migrar` no compose e no CI | Atende. Migration gerada por `npm run db:gerar` |
| `gen_random_uuid()` | Nativo no PG 17 e no PGlite | Atende, sem `pgcrypto` |
| AES-256-GCM, SHA-256, HMAC | `node:crypto` no Node 26 | Atende, sem biblioteca |
| Fail-fast das 7 variáveis | O app sobe sem nenhuma variável (modo arquivo) | Falta. Task 1, com exceção explícita para desenvolvimento |
| Rotas protegidas | Nenhuma: toda a API de planos é aberta | Falta. Tasks 5 e 6 |
| Várias instâncias | 3 réplicas atrás do Nginx, sem afinidade | Sessão no banco, nunca em memória |
| URLs absolutas de redirecionamento | O Nginx repassa `Host $host`, sem a porta | Montar URLs só a partir das variáveis, nunca de `request.url` |
| GitHub Pages | Exportação estática, sem servidor | Mantém a entrada de demonstração. `pageExtensions` já exclui `route.ts`, `proxy.ts` e `instrumentation.ts` desse build |
| CI | O job `stack` cria um plano por `curl`, sem login | O smoke passa a criar a própria sessão no banco (Task 7) |
| Credencial do Google | Não existe | Ação do usuário (ver abaixo) |

**Antes de começar:** mesclar os PRs 26, 27, 28 e 29. O 27 e o 28 alteram `Topbar.tsx`, `AppShell.tsx` e `shell.test.tsx`, que a Task 6 também altera. Depois, atualizar esta branch com a `main`.

**Só o usuário pode fazer**, no Google Cloud Console (necessário apenas para o Step 6 da Task 7):
1. Configurar a tela de consentimento como "Externo", em modo de teste, e incluir as contas de teste.
2. Criar um cliente OAuth do tipo "Aplicativo da Web" com os URIs de redirecionamento `http://localhost:3000/auth/google/callback` e `http://localhost:8080/auth/google/callback`.
3. Colocar o ID e o segredo no `.env` (containers) e no `.env.local` (`npm run dev`). Os dois já estão no `.gitignore`.

## Decisões além da spec

- **Dono do plano:** a spec não trata dos planos. Sem dono, qualquer conta Google veria os planos de todos. `planos.usuario_id` resolve isso. Consequência: um consultor só vê os próprios planos até existirem papéis, que ficam fora deste plano.
- **Planos antigos:** ficam sem dono (`NULL`) e não aparecem para ninguém até serem atribuídos por SQL (Task 7).
- **`email_verified`:** a spec só recusa e-mail não verificado quando ele já existe. Aqui o login é sempre recusado, porque um cadastro não verificado poderia reservar o e-mail de outra pessoa.
- **Validação de identidade:** endpoint `userinfo`, uma das duas opções da spec. Dispensa biblioteca de JWKS.
- **Fora do escopo:** renovação de token (seção 6, opcional), pois o app não usa APIs do Google. Por isso `access_type=offline` não é pedido.

## Global Constraints

- Textos, erros e commits em pt-BR, sem travessão. Código direto, com early returns e sem `any`.
- Variáveis obrigatórias: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `DATABASE_URL`, `TOKEN_ENCRYPTION_KEY` (64 caracteres hex), `SESSION_SECRET` (mínimo 32 caracteres), `APP_FRONTEND_URL`.
- Nunca gravar ou logar tokens, segredos ou `code` em texto puro. Mensagens de configuração citam o nome da variável, nunca o valor.
- `state`: 32 bytes aleatórios em hex. `code_verifier`: 43 a 128 caracteres URL-safe. `code_challenge_method=S256`. `scope`: `openid email profile`.
- Cookies: `criarce_oauth` (`Path=/auth/google`, `Max-Age=600`) e `criarce_sessao` (`Path=/`, `Max-Age=604800`, 7 dias). Ambos `HttpOnly; SameSite=Lax`, com `Secure` quando `APP_FRONTEND_URL` começa com `https:`.
- Repositório público: nenhum segredo, e-mail real ou credencial em código, teste, fixture ou documentação.
- Ler `node_modules/next/dist/docs/` antes de usar `proxy.ts` ou `instrumentation.ts` (regra do `AGENTS.md`).

## Review Focus

1. **Sessão expira durante a edição:** o autosave recebe 401. A pessoa continua na tela e vê "Não salvo"; não é mandada para o login com texto pendente. Teste na Task 6.
2. **Plano de outra pessoa por URL direta:** GET e PATCH respondem 404, sem revelar que o plano existe. Teste na Task 5.
3. **Dois callbacks simultâneos no primeiro login:** resultam em um usuário e um vínculo. Teste na Task 3.
4. **Banco fora do ar ao validar a sessão:** responde 503, não 401, para não parecer que a pessoa saiu. Teste na Task 5.
5. **`AUTH_DESATIVADA=1` em produção:** o app se recusa a iniciar. Teste na Task 1.

---

### Task 1: configuração com fail-fast

**Files:**
- Create: `src/server/auth/config.ts`, `src/instrumentation.ts`
- Modify: `.env.example`
- Test: `src/server/auth/__tests__/config.test.ts`

**Interfaces:**
- Produces: `type ConfigAuth = { googleClientId: string; googleClientSecret: string; googleRedirectUri: string; databaseUrl: string; chaveTokens: Buffer; segredoSessao: string; appUrl: string; cookieSeguro: boolean }`
- Produces: `lerConfigAuth(env?: Record<string, string | undefined>): ConfigAuth | null`. Devolve `null` só com `AUTH_DESATIVADA=1` fora de produção; lança `Error` nos demais casos inválidos. O padrão de `env` é `process.env`.

- [ ] **Step 1: Testes que falham**

Com `valido` sendo um objeto com as 7 variáveis em valores fictícios:

```ts
it("lê a configuração completa", () => {
  const c = lerConfigAuth(valido)!
  expect(c.chaveTokens).toHaveLength(32)
  expect(c.cookieSeguro).toBe(false) // APP_FRONTEND_URL em http://localhost
})
it.each(OBRIGATORIAS)("sem %s, lança citando o nome", (nome) => {
  expect(() => lerConfigAuth({ ...valido, [nome]: "" })).toThrow(nome)
})
it("lista todas as variáveis ausentes de uma vez e nunca mostra valores", () => {
  const erro = capturar(() => lerConfigAuth({ ...valido, GOOGLE_CLIENT_ID: "", TOKEN_ENCRYPTION_KEY: "curta" }))
  expect(erro.message).toMatch(/GOOGLE_CLIENT_ID[\s\S]*TOKEN_ENCRYPTION_KEY/)
  expect(erro.message).not.toContain("curta")
})
it("recusa http fora de localhost", () => {
  expect(() => lerConfigAuth({ ...valido, APP_FRONTEND_URL: "http://exemplo.com/planos" })).toThrow("APP_FRONTEND_URL")
})
it("AUTH_DESATIVADA=1 devolve null em desenvolvimento e lança em produção", () => {
  expect(lerConfigAuth({ AUTH_DESATIVADA: "1", NODE_ENV: "development" })).toBeNull()
  expect(() => lerConfigAuth({ ...valido, AUTH_DESATIVADA: "1", NODE_ENV: "production" })).toThrow("AUTH_DESATIVADA")
})
```

- [ ] **Step 2: Ver falhar.** Run: `npx vitest run src/server/auth`. Expected: FAIL, módulo inexistente.
- [ ] **Step 3: Implementar `lerConfigAuth`** com um schema zod. String vazia conta como ausente, porque o compose repassa variáveis vazias.
- [ ] **Step 4: Criar `src/instrumentation.ts`** com `export async function register(): Promise<void>`. Só com `NEXT_RUNTIME === "nodejs"`, importa e chama `lerConfigAuth()`; em erro, escreve a mensagem com `console.error` e chama `process.exit(1)`. O Next não executa `register` durante o build.
- [ ] **Step 5: Documentar em `.env.example`** as variáveis novas, comentadas e com valores fictícios, mais `# AUTH_DESATIVADA=1` ("só desenvolvimento: abre o app sem login") e o comando que gera cada segredo: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
- [ ] **Step 6: Ver passar e conferir o fail-fast.** Run: `npx vitest run src/server/auth`, `npm run build` e, sem variáveis, `npm run start`. Expected: testes e build passam; o `start` termina com código 1 e lista as variáveis.
- [ ] **Step 7: Commit** `feat: configuração do login com validação na inicialização`

### Task 2: criptografia, PKCE e cookies

**Files:**
- Create: `src/server/auth/cripto.ts`, `src/server/auth/pkce.ts`, `src/server/auth/cookies.ts`
- Test: `src/server/auth/__tests__/cripto.test.ts`, `pkce.test.ts`, `cookies.test.ts`

**Interfaces:**
- Produces (`cripto.ts`): `cifrar(texto: string, chave: Buffer): string` no formato `iv:authTag:ciphertext` em base64; `decifrar(cifrado: string, chave: Buffer): string`; `hashToken(token: string): string` (SHA-256 em hex).
- Produces (`pkce.ts`): `gerarState(): string`; `desafioDe(verifier: string): string`; `gerarPkce(): { verifier: string; challenge: string }`.
- Produces (`cookies.ts`): `COOKIE_SESSAO = "criarce_sessao"`; `COOKIE_OAUTH = "criarce_oauth"`; `lerCookie(request: Request, nome: string): string | null`; `montarCookie(nome: string, valor: string, opcoes: { maxAge: number; path: string; seguro: boolean }): string`; `assinar(dados: { state: string; verifier: string }, segredo: string, agora?: number): string`; `abrir(valor: string | null, segredo: string, agora?: number): { state: string; verifier: string } | null`.

- [ ] **Step 1: Testes que falham**

```ts
it("cifra com IV novo a cada vez e decifra de volta", () => {
  const a = cifrar("token", chave)
  expect(a).not.toBe(cifrar("token", chave))
  expect(Buffer.from(a.split(":")[0], "base64")).toHaveLength(12)
  expect(decifrar(a, chave)).toBe("token")
})
it("recusa conteúdo adulterado e chave errada", () => {
  const [iv, tag, dados] = cifrar("token", chave).split(":")
  const outro = Buffer.from(dados, "base64"); outro[0] ^= 1
  expect(() => decifrar([iv, tag, outro.toString("base64")].join(":"), chave)).toThrow()
  expect(() => decifrar([iv, tag, dados].join(":"), randomBytes(32))).toThrow()
})
it("state tem 64 hex e o challenge confere com o vetor da RFC 7636", () => {
  expect(gerarState()).toMatch(/^[0-9a-f]{64}$/)
  expect(gerarPkce().verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/)
  expect(desafioDe("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM")
})
it("cookie assinado abre; adulterado, com outro segredo ou após 600 s devolve null", () => {
  const v = assinar({ state: "s", verifier: "v" }, segredo, 0)
  expect(abrir(v, segredo, 599_000)).toEqual({ state: "s", verifier: "v" })
  expect(abrir(v, segredo, 601_000)).toBeNull()
  expect(abrir(v + "x", segredo, 0)).toBeNull()
  expect(abrir(v, "outro-segredo", 0)).toBeNull()
  expect(abrir(null, segredo)).toBeNull()
})
it("montarCookie inclui os atributos e Secure só quando pedido", () => {
  expect(montarCookie("a", "b", { maxAge: 600, path: "/auth/google", seguro: false })).toBe("a=b; Path=/auth/google; Max-Age=600; HttpOnly; SameSite=Lax")
  expect(montarCookie("a", "b", { maxAge: 0, path: "/", seguro: true })).toMatch(/; Secure$/)
})
```

- [ ] **Step 2: Ver falhar.** Run: `npx vitest run src/server/auth`. Expected: FAIL nos três arquivos novos.
- [ ] **Step 3: Implementar.** A assinatura é HMAC-SHA256, comparada com `timingSafeEqual` depois de conferir o tamanho.
- [ ] **Step 4: Ver passar.** Mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit** `feat: criptografia de tokens, PKCE e cookies do login`

### Task 3: tabelas, usuários e sessões

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/db/__tests__/esquema.test.ts`
- Create: `drizzle/0002_*.sql` (gerado), `src/server/auth/usuarios.ts`, `src/server/auth/sessoes.ts`
- Test: `src/server/auth/__tests__/usuarios.test.ts`, `sessoes.test.ts`

**Interfaces:**
- Consumes: `cifrar`, `decifrar`, `hashToken` (Task 2); `criarDbTeste()` de `src/server/db/teste.ts`.
- Produces: tabelas `users` e `oauth_accounts` com as colunas da seção 3 da spec; `sessoes` (`token_hash text` PK, `user_id uuid` FK cascade, `expira_em timestamptz`, `criado_em timestamptz`); `planos.usuario_id uuid NULL` FK `users(id)` com `ON DELETE RESTRICT` e índice.
- Produces: `type LoginGoogle = { sub: string; email: string; nome: string | null; avatarUrl: string | null; accessToken: string; refreshToken: string | null; expiraEm: Date; escopo: string }`
- Produces: `gravarLoginGoogle(db: Db, login: LoginGoogle, chave: Buffer): Promise<string>` (devolve `users.id`); `criarSessao(db: Db, userId: string): Promise<string>` (token em claro); `usuarioDaSessao(db: Db, token: string): Promise<string | null>`; `encerrarSessao(db: Db, token: string): Promise<void>`.

- [ ] **Step 1: Testes que falham**

```ts
it("primeiro login cria um usuário e um vínculo, com tokens cifrados", async () => {
  await gravarLoginGoogle(db, login, chave)
  const [conta] = await db.select().from(oauthAccounts)
  expect(await db.select().from(users)).toHaveLength(1)
  expect(conta.accessTokenEncrypted).not.toContain(login.accessToken)
  expect(decifrar(conta.accessTokenEncrypted!, chave)).toBe(login.accessToken)
})
it("login seguinte não duplica, atualiza o access token e preserva o refresh token", async () => {
  const id = await gravarLoginGoogle(db, { ...login, refreshToken: "r1" }, chave)
  expect(await gravarLoginGoogle(db, { ...login, accessToken: "novo", refreshToken: null }, chave)).toBe(id)
  const contas = await db.select().from(oauthAccounts)
  expect(contas).toHaveLength(1)
  expect(decifrar(contas[0].accessTokenEncrypted!, chave)).toBe("novo")
  expect(decifrar(contas[0].refreshTokenEncrypted!, chave)).toBe("r1")
})
it("reutiliza o usuário de mesmo e-mail, sem diferenciar maiúsculas", async () => {
  const [u] = await db.insert(users).values({ email: "ana@exemplo.com", emailVerified: true }).returning()
  expect(await gravarLoginGoogle(db, { ...login, email: "Ana@Exemplo.com" }, chave)).toBe(u.id)
})
it("mesmo sub com outro e-mail continua sendo o mesmo usuário", async () => {
  const id = await gravarLoginGoogle(db, login, chave)
  expect(await gravarLoginGoogle(db, { ...login, email: "novo@exemplo.com" }, chave)).toBe(id)
})
it("dois primeiros logins simultâneos geram um usuário e um vínculo", async () => {
  const ids = await Promise.all([gravarLoginGoogle(db, login, chave), gravarLoginGoogle(db, login, chave)])
  expect(ids[0]).toBe(ids[1])
  expect(await db.select().from(oauthAccounts)).toHaveLength(1)
})
it("sessão vale até expirar ou ser encerrada, e o banco guarda só o hash", async () => {
  const token = await criarSessao(db, userId)
  expect(await usuarioDaSessao(db, token)).toBe(userId)
  expect((await db.select().from(sessoes))[0].tokenHash).toBe(hashToken(token))
  await db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) })
  expect(await usuarioDaSessao(db, token)).toBeNull()
})
it("encerrar a sessão impede o uso seguinte", async () => {
  const token = await criarSessao(db, userId)
  await encerrarSessao(db, token)
  expect(await usuarioDaSessao(db, token)).toBeNull()
})
```

Em `esquema.test.ts`, inclua `"usuario_id:uuid:YES"` ao final das colunas de `planos` e as colunas das três tabelas novas.

- [ ] **Step 2: Ver falhar.** Run: `npx vitest run src/server/auth src/server/db`. Expected: FAIL.
- [ ] **Step 3: Alterar `schema.ts` e gerar a migration.** Exports: `users`, `oauthAccounts`, `sessoes`. Run: `npm run db:gerar`. Expected: um `drizzle/0002_*.sql` com três `CREATE TABLE`, a coluna nova, `uq_provider_account` e `idx_oauth_accounts_user_id`, sem `DROP`.
- [ ] **Step 4: Implementar `gravarLoginGoogle`** numa transação: busca o vínculo por `("google", sub)`; se existir, atualiza os tokens, `name` e `avatar_url`. Se não, faz upsert em `users` por e-mail em minúsculas (`email_verified = true`) e upsert em `oauth_accounts` por `(provider, provider_account_id)`. O refresh token usa `coalesce(excluded.refresh_token_encrypted, oauth_accounts.refresh_token_encrypted)`.
- [ ] **Step 5: Implementar `sessoes.ts`.** Token de 32 bytes em base64url, validade de 7 dias. `criarSessao` também apaga as sessões já expiradas.
- [ ] **Step 6: Ver passar.** Mesmo comando do Step 2. Expected: PASS.
- [ ] **Step 7: Commit** `feat: usuários, vínculos OAuth e sessões no banco`

### Task 4: rotas de login e logout

**Files:**
- Create: `src/server/auth/google.ts`, `src/app/auth/google/route.ts`, `src/app/auth/google/callback/route.ts`, `src/app/auth/logout/route.ts`
- Modify: `src/server/plan-repository.ts`
- Test: `src/server/auth/__tests__/rotas.test.ts`

**Interfaces:**
- Consumes: tudo das Tasks 1 a 3; `criarDb(url)` de `src/server/db/cliente.ts`; `comTratamentoDeBanco` de `src/server/respostas-api.ts`.
- Produces (`google.ts`): `urlDeAutorizacao(config: ConfigAuth, state: string, challenge: string): string`; `trocarCodigo(config: ConfigAuth, code: string, verifier: string): Promise<LoginGoogle>`; classes `CodigoInvalidoError`, `EmailNaoVerificadoError` e `GoogleIndisponivelError`.
- Produces (`plan-repository.ts`): `traduzirConexao<T>(tarefa: Promise<T>): Promise<T>`, a função interna de `protegerConexao` passada para o módulo e exportada, para o banco fora do ar virar 503 também aqui.
- Produces: `GET /auth/google`, `GET /auth/google/callback`, `POST /auth/logout`. Os erros que voltam ao login usam `/entrar?erro=cancelado`, `erro=tente-novamente` ou `erro=email`.

- [ ] **Step 1: Testes que falham**, com `fetch` simulado, banco de `criarDbTeste()` injetado por `vi.mock("@/server/db/cliente")` e as variáveis fictícias da Task 1:

| Teste | Asserção |
| --- | --- |
| início do login | 302 para `https://accounts.google.com/o/oauth2/v2/auth` com os 7 parâmetros da spec e cookie `criarce_oauth` com `Max-Age=600` |
| início com `AUTH_DESATIVADA=1` | 302 para `/planos`, sem cookie |
| callback com `error=access_denied` | 302 para `/entrar?erro=cancelado` e cookie temporário limpo |
| callback sem cookie, sem `state` ou com `state` diferente | 403, `fetch` não chamado, tabela `users` vazia |
| callback válido | 302 para `APP_FRONTEND_URL`; `criarce_sessao` aceito por `usuarioDaSessao`; `criarce_oauth` com `Max-Age=0`; 1 usuário e 1 vínculo |
| troca do código | corpo `application/x-www-form-urlencoded` com os 6 campos da spec, inclusive `code_verifier` |
| Google responde `400 invalid_grant` | 302 para `/entrar?erro=tente-novamente` |
| `email_verified: false` | 302 para `/entrar?erro=email`, sem gravar |
| falha de rede ou tempo esgotado | 502 |
| banco fora do ar no callback | 503 |
| nenhum erro vaza segredo | as chamadas de `console.error` não contêm `code`, token nem `GOOGLE_CLIENT_SECRET` |
| logout | 204, `criarce_sessao` com `Max-Age=0`, e o token deixa de valer; sem cookie também devolve 204 |

- [ ] **Step 2: Ver falhar.** Run: `npx vitest run src/server/auth/__tests__/rotas.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar `google.ts`.** POST em `https://oauth2.googleapis.com/token` e GET em `https://openidconnect.googleapis.com/v1/userinfo`, cada um com `AbortSignal.timeout(8000)`. Respostas validadas com zod; formato inesperado ou 5xx vira `GoogleIndisponivelError`.
- [ ] **Step 4: Implementar as rotas.** `state` comparado em tempo constante. Todo redirecionamento usa `new URL(caminho, config.appUrl)`. As respostas 403 e 502 são HTML curto em pt-BR com link para `/entrar`, porque quem as vê é uma pessoa no navegador. Todas levam `Cache-Control: no-store`.
- [ ] **Step 5: Ver passar.** Run: `npx vitest run src/server/auth`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: rotas de login com Google e logout`

### Task 5: planos por usuário na API

**Files:**
- Create: `src/server/auth/com-usuario.ts`
- Modify: `src/server/plan-repository.ts`, `src/server/plan-repository-sql.ts`, `src/app/api/plans/route.ts`, `src/app/api/plans/[id]/route.ts`, `src/app/api/plans/[id]/sections/[section]/route.ts`
- Test: `src/server/__tests__/plan-repository-sql.test.ts`, `src/server/__tests__/repositorio-padrao.test.ts`, `src/app/api/__tests__/plans.test.ts`, `src/server/auth/__tests__/com-usuario.test.ts`

**Interfaces:**
- Consumes: `lerConfigAuth`, `lerCookie`, `COOKIE_SESSAO`, `usuarioDaSessao`.
- Produces: `comUsuario(request: Request, tarefa: (usuarioId: string | null) => Promise<Response>): Promise<Response>`. Sem sessão válida, responde 401 `{ erro: "Entre para continuar." }`. Com o login desativado, chama a tarefa com `null`. Inclui o `comTratamentoDeBanco`.
- Changes: `criarRepositorioSql(db: Db, usuarioId: string | null = null)` e `repositorioPadrao(usuarioId: string | null)`. `null` enxerga só planos sem dono. A interface `PlanRepository` não muda.
- Consumes: `traduzirConexao` (Task 4), usada também na leitura da sessão.

- [ ] **Step 1: Testes que falham**

```ts
it("cada usuário só lista, abre e altera os próprios planos", async () => {
  const deAna = criarRepositorioSql(db, ana), deBia = criarRepositorioSql(db, bia)
  const plano = await deAna.criar("Da Ana")
  expect(await deBia.listar()).toEqual([])
  expect(await deBia.obter(plano.id)).toBeNull()
  await expect(deBia.salvarSecao(plano.id, "capa", plano.capa)).rejects.toThrow(/não encontrado/)
  expect((await deAna.listar()).map((p) => p.id)).toEqual([plano.id])
})
it("plano sem dono não aparece para quem entrou", async () => {
  const antigo = await criarRepositorioSql(db).criar("Antigo")
  expect(await criarRepositorioSql(db, ana).obter(antigo.id)).toBeNull()
})
```

Em `com-usuario.test.ts`: sem cookie ou com token desconhecido, 401 e a tarefa não roda; com sessão, a tarefa recebe o id; com o banco inalcançável, 503. Em `plans.test.ts`: defina `AUTH_DESATIVADA=1` no `beforeEach`, passe um `Request` em `colecao.GET`, e acrescente que as quatro operações respondem 401 com o login ativo e sem cookie.

- [ ] **Step 2: Ver falhar.** Run: `npx vitest run src/server src/app/api`. Expected: FAIL nos testes novos.
- [ ] **Step 3: Implementar.** O filtro de dono entra em `listar`, em `montar` e no `select ... for update` de `gravarSecao`; `criar` grava `usuario_id`. Só o repositório em arquivo continua em cache por diretório, para manter a fila; o SQL é criado por requisição sobre a conexão já compartilhada por `criarDb`. O teste "mesma instância por processo" passa a usar o modo arquivo.
- [ ] **Step 4: Ver passar.** Mesmo comando. Expected: PASS, inclusive o contrato existente e a migração de JSON.
- [ ] **Step 5: Commit** `feat: planos pertencem ao usuário que os criou`

### Task 6: telas

**Files:**
- Create: `src/proxy.ts`, `src/features/entrada/components/EntrarComGoogle.tsx`, `src/components/layout/BotaoSair.tsx`
- Modify: `src/app/entrar/page.tsx`, `src/features/entrada/components/TelaEntrada.tsx`, `src/components/layout/Topbar.tsx`, `src/features/plano/cliente-planos.ts`, `src/features/plano/ListaPlanos.tsx`, `src/features/plano/components/PlanoCarregado.tsx`
- Test: `src/__tests__/proxy.test.ts`, `src/features/entrada/__tests__/entrada.test.tsx`, `src/components/layout/__tests__/shell.test.tsx`, `src/features/plano/__tests__/autosave.test.tsx`, `src/features/plano/__tests__/sessao-expirada.test.tsx`

**Interfaces:**
- Consumes: as rotas da Task 4, `COOKIE_SESSAO`, `lerConfigAuth` e `modoDemo` de `cliente-planos.ts`.
- Produces: `class SessaoExpiradaError extends Error`, lançada por `clienteHttp` em 401. `EntrarComGoogle({ erro }: { erro?: string })`. `TelaEntrada` ganha a prop opcional `erro`.

- [ ] **Step 1: Testes que falham**

| Teste | Asserção |
| --- | --- |
| proxy em `/planos/x` sem cookie | 307 para `/entrar` na origem de `APP_FRONTEND_URL`, mesmo com `request.url` sem porta |
| proxy com cookie, ou com o login desativado | segue adiante |
| `TelaEntrada` | link "Entrar com Google" com `href="/auth/google"`, sem campos de e-mail e senha |
| `TelaEntrada` em modo demonstração | mantém o formulário atual |
| `erro="cancelado"`, `"tente-novamente"`, `"email"` | `role="alert"` com "Login cancelado.", "Não foi possível entrar. Tente novamente." e "Confirme o e-mail da sua conta Google antes de entrar." Outro valor não mostra nada |
| Sair | botão que faz `POST /auth/logout` e depois vai para `/entrar`; em falha, mostra "Não foi possível sair. Tente novamente." e permanece na tela. Na demonstração, continua um link |
| lista e abertura de plano com 401 | navegam para `/entrar` |
| autosave com 401 | não navega, estado `"erro"`, a seção continua em `dirty` |

- [ ] **Step 2: Ver falhar.** Run: `npx vitest run src/__tests__ src/features/entrada src/features/plano src/components/layout`. Expected: FAIL nos testes novos.
- [ ] **Step 3: Implementar `src/proxy.ts`** com `matcher: ["/planos/:path*"]`. Confere só a presença do cookie; quem autoriza é a API.
- [ ] **Step 4: Implementar as telas.** `/entrar` lê `searchParams` apenas quando `NEXT_PUBLIC_MODO_DEMO !== "1"`, para não quebrar a exportação estática. "Entrar com Google" é um `<a>`, não `Link`, para o Next não pré-carregar a rota. Atualize o texto "Versão de demonstração" só onde o formulário de demonstração continua.
- [ ] **Step 5: Ver passar e conferir os dois builds.** Run: o comando do Step 2, `npm run build` e `$env:GITHUB_PAGES = "1"; npx next build`. Expected: PASS e os dois builds concluídos. Remova a variável depois.
- [ ] **Step 6: Commit** `feat: entrada com Google, sair e aviso de sessão expirada`

### Task 7: containers, CI e validação

**Files:**
- Modify: `docker-compose.yml`, `scripts/smoke-stack.sh`, `.github/workflows/ci.yml`, `README.md`

- [ ] **Step 1: Repassar as variáveis em `docker-compose.yml`**, no serviço `app`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` e `SESSION_SECRET` como `${NOME:-}`; `GOOGLE_REDIRECT_URI` com padrão `http://localhost:8080/auth/google/callback`; `APP_FRONTEND_URL` com padrão `http://localhost:8080/planos`. Com `:-`, o `docker compose up -d postgres` continua funcionando sem `.env`.
- [ ] **Step 2: Adaptar `smoke-stack.sh`.** Criar por `psql` o usuário `smoke@criarce.invalid` e uma sessão com `encode(sha256('<token>'::bytea), 'hex')`; o token é aleatório por execução. Enviar `Cookie: criarce_sessao=<token>` nas chamadas a `/api/plans`. Acrescentar: `/api/plans` sem cookie dá 401; `/planos` sem cookie dá 307 para `http://localhost:8080/entrar`; `/auth/google` dá 302 para `accounts.google.com`; `docker compose run --rm --no-deps -e GOOGLE_CLIENT_ID= app` termina com erro e cita `GOOGLE_CLIENT_ID`. O `trap` apaga os planos e o usuário do smoke.
- [ ] **Step 3: No job `stack` do `ci.yml`**, antes de subir a stack, gravar em `$GITHUB_ENV` valores fictícios para o cliente do Google e `openssl rand -hex 32` para os dois segredos. Nenhum secret do GitHub é necessário. O job `contrato-postgres` já roda `src/server` e cobre as Tasks 2 a 5 em PostgreSQL real.
- [ ] **Step 4: Atualizar o `README.md`**: variáveis, passo a passo do Google Cloud, `AUTH_DESATIVADA=1` no `.env.local` para desenvolver sem login, remoção da limitação "Sem autenticação real" e a atribuição de um plano antigo a quem já entrou uma vez:

```sql
update planos set usuario_id = (select id from users where email = 'pessoa@exemplo.com')
where id = 'ID_DO_PLANO' and usuario_id is null;
```

- [ ] **Step 5: Verificação completa.** Run: `npm run lint`, `npm run typecheck`, `npm run test` e, no WSL com variáveis fictícias, `docker compose up -d --build --wait` seguido de `bash scripts/smoke-stack.sh`. Expected: tudo passa e o smoke termina em `OK`. Use outro nome de projeto e outras portas se a stack `criarce` do usuário estiver no ar.
- [ ] **Step 6: Login real, com o usuário.** Depende da credencial. O usuário entra com a própria conta em `http://localhost:8080`. Conferir: 1 linha em `users` e 1 em `oauth_accounts`; tokens cifrados no banco; segundo login sem duplicar; "Sair" volta a exigir login. Depois, importar o plano de testes com `npm run db:importar` e atribuí-lo à conta com o SQL acima.
- [ ] **Step 7: Commit** `ci: stack e smoke com login` e PR para `main`, sem merge.
