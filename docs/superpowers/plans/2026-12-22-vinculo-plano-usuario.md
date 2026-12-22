# Vínculo selado entre plano e usuário: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** fazer o app aceitar um plano só quando o UUID do dono e um HMAC de plano + usuário conferem.

**Architecture:** uma coluna `planos.vinculo_hash` guarda o selo, calculado com uma chave que só o servidor tem. O `comUsuario` entrega às rotas um `Dono` (usuário e chave), e o repositório SQL exige o selo em toda consulta. Um comando de terminal substitui o SQL manual para atribuir, selar e transferir planos.

**Tech Stack:** Next.js 16.5, Drizzle 0.45, PostgreSQL 17, `node:crypto`, zod 4, Vitest com PGlite. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-22-vinculo-plano-usuario.md`

## Situação atual

| Parte do pedido | Hoje | Neste plano |
| --- | --- | --- |
| UUID único do plano | `planos.id`, gerado por `crypto.randomUUID()` | Sem mudança |
| UUID do dono | `planos.usuario_id`, com chave estrangeira | Sem mudança |
| Acesso só do dono | Filtro por `usuario_id` | Filtro por `usuario_id` e selo |
| Hash | Não existe | Tasks 1 a 3 |

## Decisões

- **Chave própria**, em vez de reaproveitar `TOKEN_ENCRYPTION_KEY` ou `SESSION_SECRET`: trocar essas duas só pede um novo login, e trocar a do vínculo esconde todos os planos.
- **Coluna anulável, sem exigir selo no banco:** a migração roda sem a chave e já existe plano com dono. A regra "dono sem selo não abre" fica no app.
- **Planos sem dono** continuam visíveis só com `AUTH_DESATIVADA=1`, sem selo.

## Global Constraints

- Textos, erros e commits em pt-BR, sem travessão. Código direto, com early returns e sem `any`.
- Variável nova: `PLANO_VINCULO_KEY`, 64 caracteres hexadecimais, obrigatória com o login ativo.
- Mensagem do HMAC, exata: `plano-usuario:v1:<planoId>:<usuarioId>`. Saída: SHA-256 em hex minúsculo, 64 caracteres.
- Nunca logar chave, selo ou e-mail. O log de vínculo inválido leva só o id do plano.
- Repositório público: nenhum segredo ou e-mail real em código, teste ou documentação.
- Commits terminam com a linha `Co-Authored-By` definida na sessão.

## Review Focus

1. **Plano já existente, com dono e sem selo:** some da lista até ser selado pelo comando, sem erro 500. Testes nas Tasks 2 e 3.
2. **Selo válido copiado de outro plano do mesmo usuário:** é recusado, porque o id do plano entra no HMAC. Teste na Task 2.
3. **Importação repetida (`db:importar`) de um plano selado:** mantém dono e selo. Teste na Task 2.
4. **E-mail digitado errado no comando:** nada é gravado e a mensagem diz que a pessoa não foi encontrada. Teste na Task 3.
5. **Comando rodado com uma chave diferente da do app:** a lista mostra todos os planos como inválidos, em vez de sair em silêncio. Teste na Task 3.

---

### Task 1: chave e cálculo do selo

**Files:**
- Modify: `src/server/auth/cripto.ts`, `src/server/auth/config.ts`, `.env.example`, `docker-compose.yml`, `.github/workflows/ci.yml`
- Test: `src/server/auth/__tests__/cripto.test.ts`, `src/server/auth/__tests__/config.test.ts`
- Ajustar o ambiente fictício (`PLANO_VINCULO_KEY: "cd".repeat(32)`): `com-usuario.test.ts`, `rotas.test.ts`, `src/__tests__/proxy.test.ts`, `src/app/api/__tests__/plans.test.ts`

**Interfaces:**
- Produces: `type Dono = { usuarioId: string; chaveVinculo: Buffer }` e `selarVinculo(planoId: string, dono: Dono): string`, em `cripto.ts`
- Produces: `ConfigAuth.chaveVinculo: Buffer` e `lerChaveVinculo(env?: Record<string, string | undefined>): Buffer`, em `config.ts`. A segunda valida só `PLANO_VINCULO_KEY` (o comando da Task 3 não tem as variáveis do Google) e lança `Error` citando o nome da variável.

- [ ] **Step 1: Testes que falham**

```ts
const U1 = "00000000-0000-4000-8000-000000000001", U2 = "00000000-0000-4000-8000-000000000002"
const dono = { usuarioId: U1, chaveVinculo: Buffer.alloc(32, 1) }

it("sela plano e usuário com HMAC-SHA256", () => {
  const esperado = createHmac("sha256", dono.chaveVinculo).update(`plano-usuario:v1:p1:${U1}`).digest("hex")
  expect(selarVinculo("p1", dono)).toBe(esperado)
})
it("o selo muda com o plano, o usuário ou a chave", () => {
  const selos = [
    selarVinculo("p1", dono),
    selarVinculo("p2", dono),
    selarVinculo("p1", { ...dono, usuarioId: U2 }),
    selarVinculo("p1", { ...dono, chaveVinculo: Buffer.alloc(32, 2) }),
  ]
  expect(new Set(selos).size).toBe(4)
})
```

Em `config.test.ts`: incluir `PLANO_VINCULO_KEY` em `valido` (o teste de obrigatórias passa a cobri-la) e no `it.each` do valor de exemplo; e:

```ts
it("lerChaveVinculo exige só a própria variável", () => {
  expect(lerChaveVinculo({ PLANO_VINCULO_KEY: "cd".repeat(32) })).toEqual(Buffer.from("cd".repeat(32), "hex"))
  expect(() => lerChaveVinculo({})).toThrow("PLANO_VINCULO_KEY")
  expect(capturar(() => lerChaveVinculo({ PLANO_VINCULO_KEY: "valor-errado" })).message).not.toContain("valor-errado")
})
```

- [ ] **Step 2: Ver falhar.** `npx vitest run src/server/auth`. Esperado: FAIL, `selarVinculo` e `lerChaveVinculo` não existem.
- [ ] **Step 3: Implementar** as interfaces acima. `TOKEN_ENCRYPTION_KEY` e `PLANO_VINCULO_KEY` usam a mesma regra zod, extraída para uma constante.
- [ ] **Step 4: Configuração.**
  - `.env.example`: `# PLANO_VINCULO_KEY=64-caracteres-hexadecimais`, com o aviso de que trocá-la esconde os planos até serem selados de novo.
  - `docker-compose.yml`: `PLANO_VINCULO_KEY: ${PLANO_VINCULO_KEY:-}` nos serviços `app` e `migrar` (o comando da Task 3 roda no segundo).
  - `ci.yml`: valor de `openssl rand -hex 32` junto das variáveis fictícias.
- [ ] **Step 5: Ver passar.** `npx vitest run src/server/auth src/__tests__/proxy.test.ts src/app/api`. Esperado: PASS.
- [ ] **Step 6: Commit.** `feat: chave e selo do vínculo entre plano e usuário`

### Task 2: coluna e exigência do selo

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/plan-repository-sql.ts`, `src/server/plan-repository.ts` (`repositorioPadrao`), `src/server/auth/com-usuario.ts`, as três rotas em `src/app/api/plans/`
- Create: `drizzle/0003_*.sql`, por `npm run db:gerar`
- Test: `esquema.test.ts`, `plan-repository-sql.test.ts`, `migrar-json-para-sql.test.ts`, `com-usuario.test.ts`

**Interfaces:**
- Consumes: `Dono`, `selarVinculo`, `ConfigAuth.chaveVinculo`
- Produces: `planos.vinculoHash` (`text("vinculo_hash")`, anulável), com o check `planos_vinculo_hash_check`: `vinculo_hash is null or (usuario_id is not null and vinculo_hash ~ '^[0-9a-f]{64}$')`
- Produces: `criarRepositorioSql(db: Db, dono?: Dono | null): PlanRepository`, `repositorioPadrao(dono: Dono | null): PlanRepository` e `comUsuario(request, tarefa: (dono: Dono | null) => Promise<Response>)`. Com `Dono` no lugar do id, o compilador impede um repositório de usuário sem chave.

- [ ] **Step 1: Testes que falham** em `plan-repository-sql.test.ts`, no bloco "planos por usuário". `ana` e `bia` passam a ser `Dono`, com a mesma chave.

```ts
it("criar grava dono e selo", async () => {
  const { id } = await criarRepositorioSql(db, ana).criar("Da Ana")
  const [linha] = await db.select().from(planos)
  expect(linha).toMatchObject({ id, usuarioId: ana.usuarioId, vinculoHash: selarVinculo(id, ana) })
})

it.each(["dono trocado no banco", "sem selo", "selo de outro plano", "outra chave"])("%s: o plano não abre", async (caso) => {
  const deAna = criarRepositorioSql(db, ana)
  const alvo = await deAna.criar("Alvo"), outro = await deAna.criar("Outro")
  const mudanca = {
    "dono trocado no banco": { usuarioId: bia.usuarioId },
    "sem selo": { vinculoHash: null },
    "selo de outro plano": { vinculoHash: selarVinculo(outro.id, ana) },
    "outra chave": { vinculoHash: selarVinculo(alvo.id, { ...ana, chaveVinculo: Buffer.alloc(32, 9) }) },
  }[caso]!
  await db.update(planos).set(mudanca).where(eq(planos.id, alvo.id))
  const repo = criarRepositorioSql(db, caso === "dono trocado no banco" ? bia : ana)
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  onTestFinished(() => log.mockRestore())
  expect((await repo.listar()).map((p) => p.id)).not.toContain(alvo.id)
  expect(await repo.obter(alvo.id)).toBeNull()
  await expect(repo.salvarSecao(alvo.id, "capa", alvo.capa)).rejects.toThrow(/não encontrado/)
  expect(log.mock.calls).toEqual([["Plano com vínculo inválido", { id: alvo.id }]])
})
```

Nos demais arquivos:
- `esquema.test.ts`: `"vinculo_hash:text:YES"` no fim das colunas de `planos`; um teste de que o banco recusa selo `'abc'` e selo em plano sem dono.
- `migrar-json-para-sql.test.ts`: o teste de reimportação grava também `vinculoHash: "a".repeat(64)` e espera encontrá-lo depois.
- `com-usuario.test.ts`: `tarefa` devolve `dono?.usuarioId ?? null`, e um teste confere que `dono.chaveVinculo` é a do ambiente.

- [ ] **Step 2: Ver falhar.** `npx vitest run src/server`. Esperado: FAIL, a coluna `vinculo_hash` não existe.
- [ ] **Step 3: Schema e migração.** Editar `schema.ts` e rodar `npm run db:gerar`. O SQL gerado deve ter só `ADD COLUMN "vinculo_hash" text` e o check.
- [ ] **Step 4: Repositório.** `obter` e `salvarSecao` incluem `vinculo_hash = selarVinculo(id, dono)` no `where`; `criar` grava o selo no mesmo `insert`; `listar` busca por `usuario_id`, descarta as linhas cujo selo não confere e registra cada uma com `console.error("Plano com vínculo inválido", { id })`. Com `dono` nulo, vale o filtro atual (`usuario_id is null`).
- [ ] **Step 5: Rotas e `comUsuario`** passam a trafegar `Dono`. Os textos e códigos de resposta não mudam.
- [ ] **Step 6: Ver passar.** `npx vitest run src/server src/app` e `npm run typecheck`. Esperado: PASS e zero erros.
- [ ] **Step 7: Commit.** `feat: plano só abre com o selo do dono`

### Task 3: comando de vínculo, documentação e smoke

**Files:**
- Create: `src/server/vincular-plano.ts`, `scripts/vincular-plano.ts`
- Modify: `package.json` (`"planos:vincular": "tsx scripts/vincular-plano.ts"`), `README.md`, `scripts/smoke-stack.sh`
- Test: `src/server/__tests__/vincular-plano.test.ts`

**Interfaces:**
- Consumes: `selarVinculo`, `lerChaveVinculo`, `planos.vinculoHash`
- Produces: `listarPendentes(db: Db, chave: Buffer): Promise<{ id: string; nome: string; email: string | null; situacao: "sem dono" | "sem selo" | "selo inválido" }[]>`
- Produces: `vincularPlano(db: Db, chave: Buffer, pedido: { planoId: string; email: string; trocarDono: boolean }): Promise<"atribuído" | "selado" | "transferido">`. Lança `Error` com mensagem própria para plano inexistente, pessoa inexistente e dono diferente.

Uso: `npm run planos:vincular` lista os pendentes; `npm run planos:vincular -- <id> <email>` atribui ou sela; o terceiro argumento `trocar-dono` autoriza a transferência. Não usar `--trocar-dono`, que o npm pode consumir.

- [ ] **Step 1: Testes que falham**

| Situação inicial | Chamada | Resultado |
| --- | --- | --- |
| Plano sem dono | e-mail da Ana, em maiúsculas | `"atribuído"`; abre para Ana pelo repositório |
| Dono Ana, sem selo | e-mail da Ana | `"selado"`; abre para Ana |
| Dono Ana, selado | e-mail da Bia | rejeita com `/já pertence a outra pessoa/`; linha idêntica à anterior |
| Dono Ana, selado | e-mail da Bia, `trocarDono: true` | `"transferido"`; abre para Bia e não para Ana |
| Plano sem dono | e-mail sem cadastro | rejeita com `/pessoa não encontrada/`; linha idêntica à anterior |
| Id inexistente | e-mail da Ana | rejeita com `/plano não encontrado/` |

E dois de `listarPendentes`: com um plano de cada situação e um válido, devolve os três pendentes e omite o válido; com outra chave, um plano válido aparece como `"selo inválido"`.

- [ ] **Step 2: Ver falhar.** `npx vitest run src/server/__tests__/vincular-plano.test.ts`. Esperado: FAIL, módulo inexistente.
- [ ] **Step 3: Implementar.** `vincularPlano` roda em transação, com a linha do plano bloqueada (`for("update")`), e grava `usuario_id` e `vinculo_hash` no mesmo `update`, sem tocar em `atualizado_em`. O script lê `DATABASE_URL` e `lerChaveVinculo()`, imprime o resultado e sai com código 1 em erro, seguindo `scripts/migrar-json-para-sql.ts`.
- [ ] **Step 4: Ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Step 5: README.** Em "Login com Google": linha da `PLANO_VINCULO_KEY` na tabela; o SQL de "Planos anteriores ao login" dá lugar ao comando, com a versão da stack (`docker compose run --rm migrar npm run planos:vincular -- <id> <email>`); um parágrafo com os limites do selo listados na spec e a orientação de guardar a chave junto do backup. Em "Containers": a variável na lista do `.env`.
- [ ] **Step 6: Smoke.** Na etapa 5 de `smoke-stack.sh`, depois das 5 leituras: zerar o selo (`update planos set vinculo_hash = repeat('0', 64) where id = '$id'`) e exigir 404 em `GET /api/plans/$id`.
- [ ] **Step 7: Verificação completa.** `npm run lint` e `npm run typecheck` juntos; depois `npm run test`, sozinho; depois `npm run build`. Esperado: tudo com saída 0. Em seguida, `src/server` contra um PostgreSQL 17 descartável, com `TEST_DATABASE_URL`.
- [ ] **Step 8: Commit.** `feat: comando para vincular planos e documentação do selo`

## Implantação na stack do usuário

Depois do merge, e só com o pedido do usuário:
1. Backup com `pg_dump`.
2. Acrescentar ao `.env` uma `PLANO_VINCULO_KEY` gerada, sem exibir o valor. Sem ela, o app não inicia.
3. `docker compose up -d --build --wait` e `docker compose restart nginx`.
4. Listar os pendentes. Deve aparecer só o plano de testes, como "sem selo"; selar para o dono atual e conferir na tela. Entre os passos 3 e 4, esse plano fica oculto.

Se for preciso voltar à versão anterior, a coluna nova não atrapalha. Planos criados nesse intervalo ficam sem selo e passam pelo comando depois.
