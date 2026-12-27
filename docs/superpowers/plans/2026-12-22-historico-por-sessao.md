# Alterações dos planos associadas à sessão: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** registrar cada alteração de plano com o hash da sessão que a fez, mantendo o acesso aos planos anteriores pelo UUID do usuário.

**Architecture:** o hash por login já existe em `sessoes.token_hash`; ele passa a ser permanente, e sair só encerra a sessão. Uma tabela `plano_alteracoes` recebe uma linha por gravação, na mesma transação. O `comUsuario` entrega às rotas um `Acesso` (UUID e hash), e o repositório usa o UUID para encontrar os planos e o hash para registrar a mudança.

**Tech Stack:** Next.js 16.5, Drizzle 0.45, PostgreSQL 17, Vitest com PGlite. Nenhuma dependência e nenhuma variável de ambiente nova.

**Spec:** `docs/superpowers/specs/2026-12-22-historico-por-sessao.md`

## Situação atual

| Parte do pedido | Hoje | Neste plano |
| --- | --- | --- |
| UUID fixo por conta Google | `users.id`, reencontrado pelo vínculo em `oauth_accounts` | Sem mudança |
| Hash único por login | `sessoes.token_hash` | Sem mudança |
| Hash persistente | Apagado ao sair e na limpeza de expiradas | Task 1 |
| Planos anteriores no novo login | `planos.usuario_id` | Sem mudança; ganha teste na Task 2 |
| Alteração associada ao hash | Não existe | Task 2 |

## Global Constraints

- Textos, erros e commits em pt-BR, sem travessão. Código direto, com early returns e sem `any`.
- Nenhuma variável de ambiente nova.
- O hash da sessão nunca vai para a resposta da API nem para o log.
- Uma linha em `plano_alteracoes` por gravação aceita. Sem agrupamento e sem guardar o conteúdo.
- Repositório público: nenhum e-mail real ou segredo em código, teste ou documentação.
- Commits terminam com a linha `Co-Authored-By` definida na sessão.

## Review Focus

1. **Cookie antigo depois de sair:** a linha da sessão continua no banco, mas o acesso responde 401. Teste na Task 1.
2. **Gravação recusada (plano de outra pessoa ou dados inválidos):** não deixa registro. Teste na Task 2.
3. **Falha ao registrar a alteração:** a mudança no plano também é desfeita. Teste na Task 2.
4. **Duas sessões da mesma pessoa, em aparelhos diferentes:** cada alteração leva o hash de quem a fez. Teste na Task 2.
5. **Login desativado (`AUTH_DESATIVADA=1`):** salvar continua funcionando, sem registro. Teste na Task 2.

---

### Task 1: hash de sessão permanente

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/auth/sessoes.ts`, `src/server/auth/com-usuario.ts`
- Create: `drizzle/0003_*.sql`, por `npm run db:gerar`
- Test: `sessoes.test.ts`, `com-usuario.test.ts`, `rotas.test.ts`, `esquema.test.ts`

**Interfaces:**
- Produces: `sessoes.encerradaEm` (`instante("encerrada_em")`, anulável)
- Produces: `type Acesso = { usuarioId: string; sessaoHash: string }` e `acessoDaSessao(db: Db, token: string): Promise<Acesso | null>`, em `sessoes.ts`. Substitui `usuarioDaSessao`.
- `criarSessao` e `encerrarSessao` mantêm as assinaturas.

- [ ] **Step 1: Testes que falham** em `sessoes.test.ts`

```ts
it("encerrar bloqueia o acesso e mantém o hash com o horário", async () => {
  const token = await criarSessao(db, userId)
  expect(await acessoDaSessao(db, token)).toEqual({ usuarioId: userId, sessaoHash: hashToken(token) })
  await encerrarSessao(db, token)
  expect(await acessoDaSessao(db, token)).toBeNull()
  const [linha] = await db.select().from(sessoes)
  expect(linha).toMatchObject({ tokenHash: hashToken(token), encerradaEm: expect.any(Date) })
})

it("cada login tem hash próprio, ligado ao mesmo usuário, e as sessões expiradas permanecem", async () => {
  await criarSessao(db, userId)
  await db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) })
  await criarSessao(db, userId)
  const linhas = await db.select().from(sessoes)
  expect(new Set(linhas.map((s) => s.tokenHash)).size).toBe(2)
  expect(linhas.map((s) => s.userId)).toEqual([userId, userId])
})
```

O teste "dura 7 dias, e criar uma sessão apaga as expiradas" perde a parte da limpeza e mantém a da validade. Os demais usos de `usuarioDaSessao` nos testes passam a `(await acessoDaSessao(...))?.usuarioId`. Em `esquema.test.ts`, `"encerrada_em:timestamp with time zone:YES"` fecha as colunas de `sessoes`.

- [ ] **Step 2: Ver falhar.** `npx vitest run src/server/auth src/server/db`. Esperado: FAIL, `acessoDaSessao` não existe.
- [ ] **Step 3: Implementar.** Migração com um único `ADD COLUMN`. `criarSessao` deixa de apagar expiradas; `encerrarSessao` preenche `encerrada_em` só quando está nulo; `acessoDaSessao` exige `encerrada_em is null` e validade futura. `comUsuario` usa a nova função e, nesta tarefa, segue passando só o `usuarioId` às rotas.
- [ ] **Step 4: Ver passar.** Mesmo comando e `npm run typecheck`. Esperado: PASS e zero erros.
- [ ] **Step 5: Commit.** `feat: sessão encerrada mantém o hash no banco`

### Task 2: registro de cada alteração

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/plan-repository-sql.ts`, `src/server/plan-repository.ts` (`repositorioPadrao`), `src/server/auth/com-usuario.ts`, as três rotas em `src/app/api/plans/`, `scripts/smoke-stack.sh`, `README.md`
- Create: `drizzle/0004_*.sql`, por `npm run db:gerar`
- Test: `plan-repository-sql.test.ts`, `com-usuario.test.ts`, `esquema.test.ts`

**Interfaces:**
- Consumes: `Acesso`, `acessoDaSessao`
- Produces: tabela `planoAlteracoes` (`plano_alteracoes`):

| Coluna | Tipo | Regra |
| --- | --- | --- |
| `id` | `bigint` identity | chave primária |
| `plano_id` | `text` | FK `planos`, `on delete cascade`, não nulo |
| `secao` | `text` | não nulo; check: as 8 seções de `plano_secoes`, `avaliacoes` ou `criacao` |
| `sessao_hash` | `text` | FK `sessoes.token_hash`, `on delete restrict`, não nulo |
| `criado_em` | `timestamptz` | não nulo, padrão `now()` |

Índices em `(plano_id, criado_em)` e em `sessao_hash`.

- Produces: `criarRepositorioSql(db: Db, acesso?: Acesso | null): PlanRepository`, `repositorioPadrao(acesso: Acesso | null): PlanRepository` e `comUsuario(request, tarefa: (acesso: Acesso | null) => Promise<Response>)`

- [ ] **Step 1: Testes que falham** em `plan-repository-sql.test.ts`, no bloco "planos por usuário". `ana` e `bia` passam a ser `Acesso`, com sessões reais no banco (a FK exige); `ana2` é outra sessão da Ana.

```ts
const historico = () =>
  db.select({ planoId: planoAlteracoes.planoId, secao: planoAlteracoes.secao, sessaoHash: planoAlteracoes.sessaoHash })
    .from(planoAlteracoes).orderBy(planoAlteracoes.id)

it("novo login recupera o plano e registra com o hash novo", async () => {
  const { id, capa } = await criarRepositorioSql(db, ana).criar("Da Ana")
  const depois = criarRepositorioSql(db, ana2)
  expect((await depois.listar()).map((p) => p.id)).toEqual([id])
  await depois.salvarSecao(id, "capa", { ...capa, empresa: "Nova" })
  await criarRepositorioSql(db, ana).salvarSecao(id, "avaliacoes", { mercado: "Bom" })
  expect(await historico()).toEqual([
    { planoId: id, secao: "criacao", sessaoHash: ana.sessaoHash },
    { planoId: id, secao: "capa", sessaoHash: ana2.sessaoHash },
    { planoId: id, secao: "avaliacoes", sessaoHash: ana.sessaoHash },
  ])
})

it("gravação recusada não deixa registro", async () => {
  const deAna = criarRepositorioSql(db, ana)
  const { id, capa } = await deAna.criar("Da Ana")
  await expect(criarRepositorioSql(db, bia).salvarSecao(id, "capa", capa)).rejects.toThrow(/não encontrado/)
  await expect(deAna.salvarSecao(id, "capa", { empresa: 42 })).rejects.toThrow()
  expect(await historico()).toHaveLength(1)
})

it("sem registro possível, a alteração é desfeita", async () => {
  const { id, capa } = await criarRepositorioSql(db, ana).criar("Da Ana")
  const semSessao = criarRepositorioSql(db, { ...ana, sessaoHash: "inexistente" })
  await expect(semSessao.salvarSecao(id, "capa", { ...capa, empresa: "Nova" })).rejects.toThrow()
  await expect(semSessao.criar("Outro")).rejects.toThrow()
  expect((await criarRepositorioSql(db, ana).obter(id))?.capa.empresa).toBe("")
  expect(await criarRepositorioSql(db, ana).listar()).toHaveLength(1)
})

it("com o login desativado, salva sem registro", async () => {
  const semLogin = criarRepositorioSql(db)
  const { id, capa } = await semLogin.criar("Local")
  await semLogin.salvarSecao(id, "capa", { ...capa, empresa: "Nova" })
  expect(await historico()).toEqual([])
})
```

Nos demais arquivos:
- `esquema.test.ts`: colunas de `plano_alteracoes`; recusa de seção desconhecida; recusa de apagar uma sessão que tem alterações.
- `com-usuario.test.ts`: `tarefa` devolve `acesso?.usuarioId ?? null`; em "API de planos com login", entrar, criar um plano, sair (`encerrarSessao`), entrar de novo com o mesmo usuário e conferir que `GET /api/plans` traz o plano, que o cookie antigo recebe 401 e que nenhuma resposta contém os hashes.

- [ ] **Step 2: Ver falhar.** `npx vitest run src/server`. Esperado: FAIL, `planoAlteracoes` não existe.
- [ ] **Step 3: Implementar.** Schema e migração; `criar` e `gravarSecao` inserem o registro dentro da transação que já existe, quando há `acesso`. Rotas e `comUsuario` passam a trafegar `Acesso`. `migrarPlanos` não registra alteração: importar não é uma sessão.
- [ ] **Step 4: Ver passar.** `npx vitest run src/server src/app` e `npm run typecheck`. Esperado: PASS e zero erros.
- [ ] **Step 5: Smoke.** Na etapa 5 de `smoke-stack.sh`, depois das leituras, exigir que `select count(*) from plano_alteracoes where plano_id = '$id' and secao = 'criacao' and sessao_hash = encode(sha256('$TOKEN'::bytea), 'hex')` devolva 1. A limpeza atual já apaga planos antes dos usuários, ordem que a nova FK exige.
- [ ] **Step 6: README.** Em "Login com Google", um parágrafo sobre o histórico e o que ele não guarda, com a consulta abaixo. Em "Modelo híbrido": oito tabelas, com `plano_alteracoes`, e `sessoes` como registro permanente dos logins.

```sql
select a.criado_em, a.secao, u.email, left(a.sessao_hash, 12) as sessao
from plano_alteracoes a join sessoes s on s.token_hash = a.sessao_hash join users u on u.id = s.user_id
where a.plano_id = 'ID_DO_PLANO' order by a.id desc;
```

- [ ] **Step 7: Verificação completa.** `npm run lint` e `npm run typecheck` juntos; depois `npm run test`, sozinho; depois `npm run build`. Esperado: tudo com saída 0. Em seguida, `src/server` contra um PostgreSQL 17 descartável, com `TEST_DATABASE_URL`.
- [ ] **Step 8: Commit.** `feat: cada alteração do plano fica associada à sessão`

## Implantação na stack do usuário

Depois do merge, e só com o pedido do usuário: backup com `pg_dump`, `docker compose up -d --build --wait` e `docker compose restart nginx`. O `.env` não muda, o login atual continua válido e nenhum plano fica oculto. Conferir salvando um campo, saindo, entrando de novo e lendo a consulta do README.

**Volta à versão anterior:** ela não conhece `encerrada_em`, então aceitaria de novo as sessões já encerradas, e apaga sessões ao sair e ao entrar, o que a nova FK recusa. Com o app novo parado e antes de iniciar o antigo:

```sql
begin;
create table sessoes_historico as select token_hash, user_id, criado_em, encerrada_em from sessoes;
alter table plano_alteracoes drop constraint plano_alteracoes_sessao_hash_sessoes_token_hash_fk;
delete from sessoes where encerrada_em is not null;
commit;
```

`sessoes_historico` preserva de quem é cada hash. Para adotar de novo a versão nova, devolver a `sessoes` as linhas que faltarem antes de recriar a FK.
