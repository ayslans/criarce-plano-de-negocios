# Política de idempotência no CriarCE: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada gravação de plano tem no máximo um efeito, fica versionada e auditada, e só é acessível pela conta dona, com isolamento garantido pelo PostgreSQL.

**Architecture:** Cinco schemas novos com RLS. Um executor idempotente faz claim, efeito, ledger e auditoria em uma transação. O repositório SQL passa a gravar planos cifrados em `entities.entity_registry`; as tabelas antigas ficam intactas.

**Tech Stack:** Next.js 16.5, TypeScript, Drizzle 0.45, postgres.js, PostgreSQL 17, PGlite, Vitest, `node:crypto`, `node:zlib`.

**Spec:** `docs/superpowers/specs/2026-12-22-politica-idempotencia-criarce.md` (prevalece) e `docs/superpowers/specs/2026-12-22-politica-idempotencia.md` (a "política").

## Global Constraints

- Nenhuma dependência nova. Nenhuma variável secreta nova no `.env`. Sem `any`.
- Textos, comentários e commits em português, sem travessão. Comentário só para o porquê.
- Segredo, e-mail, conteúdo do plano ou chave nunca em log, `metadata`, `payload_jsonb`, `payload_delta` ou `response_body`.
- `account_hash` vem só da sessão autenticada, nunca do corpo, da URL ou de cabeçalho.
- Toda consulta às tabelas novas roda em transação, com papel local e `set_config(..., true)`. Nunca `SET` de sessão.
- Nada de `DELETE`, `TRUNCATE` ou `SECURITY DEFINER` no código do app.
- Números seguem o formato `toFixed(10)` só no hash; o conteúdo gravado não muda.
- `idempotency_key`: `^[A-Za-z0-9:_-]{16,128}$`. Lease: 2 minutos. Limite de tentativas: 5.
- O código segue o padrão da base: funções curtas, early return, ternário simples, nomes em português.
- Commits terminam com `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

- Texto A salvo com resposta perdida, depois B, depois A de novo: o plano termina com A (Task 6).
- Chave mestra trocada ou ausente com dados no banco: erro claro, nunca lista vazia nem chave nova (Tasks 3 e 5).
- Duas gravações simultâneas em seções diferentes do mesmo plano: nenhuma se perde (Task 4, contrato existente).
- Envelope copiado de um plano para outro da mesma conta: a leitura falha (Task 1).
- `db:migrar` interrompido no meio e repetido: completa sem duplicar (Task 5).

---

### Task 1: Canonicalização, hashes, envelope e arquivos de chave

**Files:**
- Create: `src/server/seguranca/canonico.ts`, `src/server/seguranca/envelope.ts`, `src/server/seguranca/chaves.ts`
- Test: `src/server/seguranca/__tests__/canonico.test.ts`, `envelope.test.ts`, `chaves.test.ts`

**Interfaces (Produces):**

```ts
// canonico.ts
export function canonicalizar(valor: unknown): string
export function sha256(texto: string): string            // hex
export function hashRequisicao(operacao: string, conteudo: unknown): string // sha256(`v1|${operacao}|${canonicalizar(conteudo)}`)
// chaves.ts
export type Chaves = { hash: Buffer; cifra: Buffer }
export const dirChaves: () => string                      // process.env.CHAVES_DIR ?? "data/chaves"
export function derivarChaves(mestra: Buffer): Chaves     // HMAC-SHA256(mestra, "criarce|hash|v1") e "criarce|cifra|v1"
export function impressaoDaChave(chaves: Chaves): string  // HMAC-SHA256(hash, "v1|impressao") hex
export function lerMestra(dir: string): Buffer | null     // null só se o arquivo não existe; conteúdo inválido lança
export function criarSegredo(dir: string, nome: "mestra" | "senha-app"): string // cria se faltar, devolve o conteúdo
export function accountHash(chaves: Chaves, sujeito: string): string           // HMAC de `v1|conta|${sujeito}`
export function naturalKeyHash(chaves: Chaves, tipo: string, chave: string): string // HMAC de `v1|${tipo}|${chave}`
// envelope.ts
export function selar(conteudo: Buffer, chave: Buffer, contexto: string): Buffer   // iv(12) | tag(16) | dados
export function abrir(envelope: Buffer, chave: Buffer, contexto: string): Buffer
export function selarJson(valor: unknown, chave: Buffer, contexto: string): Buffer // JSON comprimido com gzip e selado
export function abrirJson(envelope: Buffer, chave: Buffer, contexto: string): unknown
```

- [ ] **Step 1: Testes que falham**

`canonico.test.ts`: chaves fora de ordem dão a mesma saída; `"  a   b "` equivale a `"a b"`; `"e\u0301"` equivale a `"é"`; `150` vira `"150.0000000000"` e `-0` equivale a `0`; propriedades `undefined` são omitidas; a ordem de listas importa; `{a:1}` e `{a:"1"}` diferem; os campos `trace_id`, `sent_at`, `attempt_number` e `user_agent` são ignorados só na raiz; `hashRequisicao("a", x)` difere de `hashRequisicao("b", x)`.

`envelope.test.ts`: ida e volta de um plano (`planoPadrao("x")`); mesmo conteúdo gera envelopes diferentes; contexto diferente, chave diferente e um byte alterado lançam; envelope com menos de 28 bytes lança.

`chaves.test.ts` (pasta temporária): `lerMestra` devolve `null` sem arquivo; `criarSegredo` grava 64 caracteres hexadecimais, com modo `0o600` fora do Windows, e a segunda chamada devolve o mesmo valor; 5 chamadas concorrentes convergem para um valor; arquivo com conteúdo inválido faz `lerMestra` lançar sem citar o conteúdo; `hash` e `cifra` diferem; contas diferentes têm hashes diferentes.

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/server/seguranca`. Esperado: FAIL por módulo inexistente.
- [ ] **Step 3: Implementar.** Números entram como `toFixed(10)` sem aspas. `criarSegredo` grava em arquivo temporário e usa `linkSync` para o nome final; `EEXIST` significa que outro processo venceu, e o valor dele é lido. Todo GCM usa `authTagLength: 16`.
- [ ] **Step 4: Rodar e ver passar**, mais `npm run typecheck` e `npm run lint`.
- [ ] **Step 5: Commit** `feat: hashes canônicos, envelope cifrado e arquivos de chave`

---

### Task 2: Schemas, papéis e RLS

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/db/teste.ts`, `drizzle.config.ts` (só se o gerador exigir `schemaFilter`)
- Create: `drizzle/0005_*.sql` (gerado), `drizzle/0006_*.sql` (`npx drizzle-kit generate --custom --name isolamento_por_conta`)
- Test: `src/server/db/__tests__/isolamento.test.ts`

**Interfaces (Produces):** tabelas Drizzle `contas`, `chaveMestra` (schema `security`), `entidades`, `versoesEntidade`, `aliasesEntidade`, `candidatosDuplicidade` (`entities`), `chavesIdempotencia` (`idempotency`), `transacoes`, `eventosSaida` (`ledger`), `acoesAuditadas` (`audit`). Nomes físicos, colunas, checks, FKs e índices são os da seção 3.2 da política. As propriedades TypeScript são o camelCase dos nomes físicos (`accountHash`, `piiEnvelope`). `security.chave_mestra`: `id boolean primary key default true check (id)`, `impressao text not null` com check de 64 hex, `criado_em timestamptz not null default now()`.

- [ ] **Step 1: Testes que falham** (`isolamento.test.ts`, com `criarDbTeste()`; dados semeados como superusuário; consultas dentro de `db.transaction` com `set local role app_agent_rw`)

```ts
it("sem app.account_hash, app_agent_rw lê zero linhas e não escreve")            // critério 5
it("com o hash de A, não lê, não atualiza e não insere em nome de B")             // critério 6
it("com o hash de A, transação e versão não referenciam entidade ou tx de B")     // critério 6, via FK
it("UPDATE e DELETE falham com 42501 em transactions, entity_versions, entity_aliases e agent_action_log")
it("até o superusuário recebe 42501 ao alterar uma tabela append-only")
it("app_agent_rw não tem DELETE nem TRUNCATE em nenhuma tabela dos cinco schemas") // has_table_privilege
it("todas as tabelas com account_hash têm RLS ativa e forçada")                   // pg_class
it("duas entidades ativas com a mesma chave natural falham com 23505; superseded libera a chave")
it("campos imutáveis da entidade falham com 42501 e tombstoned não volta a active (22023)")
it("depois do commit, a mesma conexão sem set_config lê zero linhas")             // critério 9
it("app_outbox_worker só alcança ledger.outbox_events")
it("criarce_app não é superusuário, não ignora RLS e não lê planos nem plano_secoes")
```

O teste do critério 9 usa uma única conexão: com `TEST_DATABASE_URL`, abrir `postgres(url, { max: 1 })`; no PGlite a conexão já é única. O código SQLSTATE fica em `erro.cause.code`.

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/server/db`
- [ ] **Step 3: Implementar.**
  - `0005` vem de `npm run db:gerar`. Em caso de erro por caminho longo no Windows, ver a nota de ambiente do despacho.
  - `0006` traz o SQL das seções 3.2 (funções e gatilhos), 4.2 e 4.3 da política, sem alterar nomes, com `set search_path = pg_catalog` nas funções. Papéis pertencem ao cluster: cada `CREATE ROLE` fica em bloco `DO` que só cria se não existir.
  - Acrescentar a `0006`:
    - `app_provisioning_rw` (mesmos atributos de `app_agent_rw`): `USAGE` em `security`, `EXECUTE` em `current_account_hash()`, `SELECT`, `INSERT` e `UPDATE (status, kms_key_ref, updated_at)` em `security.accounts`, com políticas de `SELECT`, `INSERT` e `UPDATE` limitadas à conta do contexto.
    - `criarce_app`: `LOGIN`, sem senha, `NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION`; membro de `app_agent_rw` e `app_provisioning_rw`; em `public`, `SELECT, INSERT, UPDATE` em `users`, `oauth_accounts` e `sessoes` e `SELECT` em `startups_portfolio`; `USAGE` em `security` e `SELECT` em `security.chave_mestra`. Nada mais.
    - `SELECT` em `security.chave_mestra` para `app_agent_rw`.
  - `teste.ts`: a limpeza precisa citar o schema de cada tabela (`getTableConfig(t).schema`).
- [ ] **Step 4: Rodar** `npx vitest run src/server`, `npm run typecheck`, `npm run lint`. Esperado: PASS, inclusive os testes antigos.
- [ ] **Step 5: Commit** `feat: schemas de idempotência com isolamento por conta no banco`

---

### Task 3: Contexto de conta e executor idempotente

**Files:**
- Create: `src/server/seguranca/conta.ts`, `src/server/idempotencia/executor.ts`
- Test: `src/server/seguranca/__tests__/conta.test.ts`, `src/server/idempotencia/__tests__/executor.test.ts`

**Interfaces**
- Consumes: Tasks 1 e 2; `Acesso` de `src/server/auth/sessoes.ts`.
- Produces:

```ts
// conta.ts
export const SEM_LOGIN = "sem-login"
export type Conta = { accountHash: string; dek: Buffer; ator: { tipo: "user" | "system"; id: string } }
export class ContaInativaError extends Error {}
export class ChaveMestraError extends Error {}
export async function conferirChaveMestra(db: Db, chaves: Chaves): Promise<void>   // memoriza só o sucesso, por db
export async function abrirConta(db: Db, chaves: Chaves, acesso: Acesso | null): Promise<Conta> // cria a conta se faltar
export function comConta<T>(db: Db, conta: Pick<Conta, "accountHash">, tarefa: (tx: Db) => Promise<T>): Promise<T>
// executor.ts
export type Pedido = { operacao: string; chave: string; conteudo: unknown; correlationId?: string }
export type Efeito = {
  entityId: string; versao: number; status: number; antes: string | null; depois: string
  delta?: Record<string, string>; evento?: { tipo: string; payload: Record<string, string> }
}
export type Recusa = { recusa: string; status: number }
export type Resultado =
  | { tipo: "executado" | "repetido"; status: number; entityId: string; versao: number }
  | { tipo: "recusado"; status: number; motivo: string }
  | { tipo: "pendente"; status: 202 }
  | { tipo: "em_andamento"; status: 409; esperarS: number }
  | { tipo: "divergente"; status: 409 }
export function executar(db: Db, conta: Conta, pedido: Pedido, efeito: (tx: Db) => Promise<Efeito | Recusa>): Promise<Resultado>
export function auditarRecusa(db: Db, conta: Conta, acao: string, motivo: string, chave?: string): Promise<void>
```

- [ ] **Step 1: Testes que falham**

`conta.test.ts`: a primeira abertura cria a conta e a segunda devolve a mesma DEK; 5 aberturas concorrentes criam uma conta; conta `suspended` lança `ContaInativaError` e deixa auditoria `denied`; `acesso` nulo usa `sem-login` e ator `system`; impressão ausente ou diferente no banco lança `ChaveMestraError`, com mensagem que cita `npm run db:migrar` e `CHAVES_DIR`; `comConta` roda com `current_user = app_agent_rw`.

`executor.test.ts` (efeito de teste que insere uma entidade e a versão 1):

```ts
it("a mesma chave duas vezes: mesmo resultado, 1 transação, 1 evento, auditoria executed e replayed") // critério 1
it("10 pedidos simultâneos com a mesma chave executam o efeito uma vez")                              // critério 2
it("mesma chave com outro conteúdo: divergente, sem efeito, auditoria conflict_mismatch")             // critério 3
it("processing com lease vencido é retomado com attempt_count + 1 e uma transação")                   // critério 4
it("processing com lease válido: em_andamento com esperarS entre 1 e 120, sem efeito")
it("awaiting_approval: pendente, sem efeito")
it("failed_retryable reexecuta; na 5ª tentativa vira failed_terminal sem executar")
it("recusa grava failed_terminal, transação rejected e auditoria denied, e repete igual")
it("exceção no efeito não deixa chave nem transação e registra error na auditoria")
it("a mesma chave em contas ou operações diferentes são intenções independentes")
it("chave fora do formato lança antes de abrir transação")
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/server/seguranca src/server/idempotencia`
- [ ] **Step 3: Implementar** a sequência da seção 5 e a matriz da 6.2 da política.
  - `request_hash = hashRequisicao(operacao, conteudo)`. A divergência é conferida antes de qualquer estado.
  - `tx_id` é gerado no app; a transação é inserida com ele e a chave é atualizada depois. `last_error_code` guarda o motivo da recusa, e `response_status`, o código.
  - `response_body = { entityId, versao }`.
  - Prazos usam `now()` do banco, nunca o relógio do app.
  - `abrirConta` insere com `set local role app_provisioning_rw` e `on conflict do nothing`, e depois lê a linha vencedora. Contexto do envelope da DEK: `dek|<account_hash>`.
  - A auditoria `error` roda em transação própria; se ela falhar, o erro original é o que sobe.
- [ ] **Step 4: Rodar** `npx vitest run src/server`, typecheck e lint. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: executor idempotente com transação e auditoria por conta`

---

### Task 4: Repositório de planos e rotas

**Files:**
- Create: `src/server/planos-legados.ts` (recebe `linhasDoPlano` e a leitura das tabelas antigas)
- Modify: `src/server/plan-repository-sql.ts`, `src/server/plan-repository.ts`, `src/server/respostas-api.ts`, `src/server/migrar-planos.ts`, `scripts/migrar-json-para-sql.ts` (chaves lidas de `dirChaves()`), `src/app/api/plans/route.ts`, `src/app/api/plans/[id]/sections/[section]/route.ts`, `scripts/criar-plano-exemplo.mjs`
- Test: `src/server/__tests__/plan-repository-sql.test.ts`, `migrar-json-para-sql.test.ts`, `repositorio-padrao.test.ts`, `src/app/api/__tests__/plans.test.ts`, `src/server/auth/__tests__/com-usuario.test.ts`

**Interfaces**
- Consumes: Tasks 1 a 3.
- Produces:

```ts
// plan-repository.ts
export interface PlanRepository {
  listar(): Promise<ResumoPlano[]>
  obter(id: string): Promise<BusinessPlan | null>
  criar(nome: string, chave?: string): Promise<BusinessPlan>
  salvarSecao(id: string, secao: SecaoSalvavel, dados: unknown, chave?: string): Promise<BusinessPlan>
  recusar(acao: string, motivo: string, chave?: string): Promise<void>  // no arquivo, não faz nada
}
export class IdempotenciaError extends Error { constructor(readonly status: 202 | 409, mensagem: string, readonly esperarS?: number) }
// plan-repository-sql.ts
export function criarRepositorioSql(db: Db, chaves: Chaves, acesso?: Acesso | null): PlanRepository
export async function gravarPlano(tx: Db, conta: Conta, chaves: Chaves, plano: BusinessPlan, status: number): Promise<Efeito> // cria ou versiona
export async function lerPlano(tx: Db, conta: Conta, chaves: Chaves, id: string, travar?: boolean): Promise<{ entityId: string; plano: BusinessPlan } | null>
// migrar-planos.ts
export async function migrarPlanos(origem: PlanRepository, db: Db, ids: string[], chaves: Chaves, acesso?: Acesso | null): Promise<ResultadoMigracao>
// planos-legados.ts
export function linhasDoPlano(plano: BusinessPlan)                                  // movida sem mudança
export async function lerPlanoLegado(db: Db, id: string): Promise<BusinessPlan | null> // o antigo `montar`, sem filtro de dono
```

- [ ] **Step 1: Testes que falham.** O contrato existente continua valendo sem mudança. Em `plan-repository-sql.test.ts`, trocar as conferências nas tabelas antigas por estas:

```ts
it("nome, empresa e conteúdo não aparecem em texto claro em nenhuma tabela nova")  // to_jsonb de cada tabela sem a marca
it("cada gravação cria uma versão e uma transação com o hash da sessão que a fez") // actor_id
it("criar duas vezes com a mesma chave devolve o mesmo plano e lista só um")
it("nomes iguais com chaves diferentes criam dois planos")
it("replay de uma gravação antiga devolve a resposta daquela versão e não altera o plano")
it("plano de outra conta: não encontrado, transação rejected na conta de quem tentou")
it("alias leva o id antigo ao plano canônico em obter e salvarSecao")              // critério 8
it("chave mestra diferente da do banco lança ChaveMestraError em listar, sem lista vazia")
```

Os testes de "planos por usuário" ficam, com as conferências adaptadas ao ledger. Em `plans.test.ts`: POST e PATCH sem `Idempotency-Key`, ou com chave de 15 caracteres, devolvem 400 citando o cabeçalho; os demais testes passam a enviar a chave. Em `migrar-json-para-sql.test.ts`, as regras atuais (não sobrescrever o mais novo, atualizar o mais antigo) valem na conta escolhida, e o teste de dono vira: importar para a conta de Ana não altera a conta `sem-login`. Um teste de rota com banco cobre 409 na divergência e `Retry-After` no lease válido.

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/server src/app/api`
- [ ] **Step 3: Implementar.**
  - Operações: `plano.criar` (conteúdo `{ nome }`) e `plano.salvar_secao` (conteúdo `{ id, secao, dados }`). Sem `chave`, o repositório gera `crypto.randomUUID()`; quem exige o cabeçalho é a rota.
  - `lerPlano` procura o alias antes da entidade, só vê `status = 'active'` e, com `travar`, usa `for update`. O plano lido passa por `businessPlanSchema.parse`, que completa seções novas com o padrão.
  - `salvarSecao` lê com trava, troca a seção, define `atualizadoEm` como o maior entre agora e o valor atual, e chama `gravarPlano`.
  - A resposta vem sempre da versão indicada no `Resultado`, tanto em `executado` quanto em `repetido`.
  - `repositorioPadrao` lê a chave mestra uma vez por processo; arquivo ausente lança `ChaveMestraError` antes de qualquer consulta de plano. Falha de conexão continua virando `BancoIndisponivelError`.
  - `comTratamentoDeBanco`: `IdempotenciaError` responde com o status e, com `esperarS`, `Retry-After`; `ContaInativaError`, 403; `ChaveMestraError`, 500 com mensagem genérica na resposta e a causa no log.
  - As rotas validam o cabeçalho depois da sessão e chamam `recusar` quando o corpo é inválido.
  - `migrarPlanos` grava pelo `executar`, com ator `system`, operação `plano.importar` e chave `importar:<sha256 de id e atualizadoEm>`, preservando id e datas.
  - `criar-plano-exemplo.mjs` envia uma chave por requisição.
- [ ] **Step 4: Rodar** `npm run test`, typecheck e lint. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: planos cifrados, versionados e idempotentes no banco`

---

### Task 5: Preparo das chaves, migração dos planos, importação e vínculo

**Files:**
- Create: `src/server/seguranca/preparar.ts`, `scripts/preparar-seguranca.ts`, `scripts/vincular-plano.ts`
- Modify: `src/server/migrar-planos.ts`, `scripts/migrar-json-para-sql.ts`, `src/server/db/cliente.ts`, `package.json`
- Test: `src/server/seguranca/__tests__/preparar.test.ts`, `src/server/__tests__/migrar-json-para-sql.test.ts`, `src/server/__tests__/migrar-legados.test.ts`, `src/server/db/__tests__/cliente.test.ts`

**Interfaces (Produces):**

```ts
export async function prepararChaves(db: Db, dir: string): Promise<Chaves>            // preparar.ts
export async function prepararLoginDoApp(db: Db, dir: string): Promise<void>          // ALTER ROLE criarce_app PASSWORD
export async function migrarLegados(db: Db, chaves: Chaves): Promise<ResultadoMigracao>  // migrar-planos.ts
export async function vincularPlano(db: Db, chaves: Chaves, email: string, id: string): Promise<"vinculado" | "usuario_inexistente" | "plano_inexistente">
export function urlDoApp(url: string, dir: string): string                           // cliente.ts
```

Scripts do `package.json`: `"db:migrar": "drizzle-kit migrate && tsx scripts/preparar-seguranca.ts"` e `"db:vincular": "tsx scripts/vincular-plano.ts"`.

- [ ] **Step 1: Testes que falham**
  - `preparar.test.ts`: banco e pasta vazios criam chave e impressão; repetir não muda nada; impressão no banco sem arquivo lança `ChaveMestraError` **e não cria arquivo**; chave de outro banco lança.
  - `migrar-legados.test.ts`: planos de Ana, de Bia e sem dono, inseridos nas tabelas antigas, aparecem iguais (`toEqual`) para o dono certo; repetir devolve só `ignorados`; plano editado depois da migração não volta atrás; um plano corrompido vira falha com o id e os demais migram; as tabelas antigas não mudam; a transação leva ator `system`.
  - `vincularPlano`: o plano aparece para a pessoa com o mesmo id e some de `sem-login` como `tombstoned`; repetir devolve `plano_inexistente`.
  - `cliente.test.ts`: `postgres://criarce_app@h/db` recebe a senha do arquivo; URL com senha ou com outro usuário não muda; arquivo ausente lança citando `npm run db:migrar`, sem expor a URL.
- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/server`
- [ ] **Step 3: Implementar.** Tudo grava pelo `executar`, com ator `system`. As chaves são determinísticas: `migracao:<sha256 de id e atualizadoEm>` (operação `plano.migrar`); o vínculo usa `plano.vincular` na conta de destino e `plano.remover` na de origem, destino primeiro e origem depois, para que uma queda nunca perca o plano. `prepararChaves` confere o banco antes de criar qualquer arquivo. `db:importar` aceita um e-mail opcional como argumento; sem ele, usa `sem-login`. Os scripts terminam com código 1 se houver falha e nunca imprimem conteúdo, e-mail ou segredo.
- [ ] **Step 4: Rodar** `npx vitest run src/server`, typecheck e lint. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: db:migrar prepara as chaves e converte os planos existentes`

---

### Task 6: Chave de idempotência no navegador

**Files:**
- Modify: `src/features/plano/cliente-planos.ts`
- Test: `src/features/plano/__tests__/cliente-http.test.ts` (novo); ajustar os existentes só se conferirem cabeçalhos exatos

**Interfaces (Produces):** `clienteHttp.criar` e `clienteHttp.salvarSecao` enviam `Idempotency-Key`. A assinatura de `ClientePlanos` não muda.

- [ ] **Step 1: Testes que falham**

```ts
it("criar e salvarSecao enviam Idempotency-Key no formato aceito")
it("falha de rede e reenvio do mesmo conteúdo repetem a chave")
it("depois do sucesso, o mesmo conteúdo leva chave nova")
it("A falha, B é salvo, A é reenviado: A leva chave diferente da primeira")
it("dois envios simultâneos iguais levam a mesma chave")
it("seções e planos diferentes não compartilham chave")
it("resposta 400 ou 409 descarta a chave; 401, 500 e 503 mantêm")
```

- [ ] **Step 2: Rodar e ver falhar.** `npx vitest run src/features/plano`
- [ ] **Step 3: Implementar** com um `Map<string, { corpo: string; chave: string }>` por método e URL. Corpo novo substitui a entrada. O sucesso remove a entrada só se ela ainda tiver a mesma chave. Usar `crypto.getRandomValues`, porque `randomUUID` não existe em página HTTP fora de localhost.
- [ ] **Step 4: Rodar** `npm run test`, typecheck e lint. Esperado: PASS.
- [ ] **Step 5: Commit** `feat: navegador reenvia a mesma gravação com a mesma chave`

---

### Task 7: Containers, CI, smoke e documentação

**Files:**
- Modify: `Dockerfile`, `docker-compose.yml`, `scripts/smoke-stack.sh`, `.github/workflows/ci.yml`, `.env.example`, `README.md`

- [ ] **Step 1: Containers.**
  - Volume `criarce-chaves` em `/app/data/chaves`: leitura e escrita no `migrar`, `:ro` no `app`. Os dois rodam como `node`; a pasta é criada com dono `node` nas imagens `builder` e `runner`, para o volume novo herdar a permissão.
  - `app` usa `DATABASE_URL: postgres://criarce_app@postgres:5432/${POSTGRES_DB:-criarce}`; `migrar` mantém a URL atual.
- [ ] **Step 2: Smoke.** POST com `Idempotency-Key`; repetir o POST com a mesma chave devolve o mesmo id e deixa 1 transação, com `actor_id` igual ao hash da sessão; a mesma chave com outro nome devolve 409; `pg_stat_activity` mostra o app como `criarce_app` e nunca como `$DB_USER`; `to_jsonb` do registro não contém `Smoke Containers`. A limpeza apaga só as linhas da conta do usuário de smoke, em uma sessão com `set session_replication_role = replica`, com um comentário sobre o motivo (os gatilhos append-only valem também para o superusuário).
- [ ] **Step 3: CI.** `CHAVES_DIR: ${{ runner.temp }}/chaves` no job `contrato-postgres`.
- [ ] **Step 4: README e `.env.example`.** Atualizar login (dono de plano, histórico pelo ledger com a consulta SQL nova), banco (chaves, `db:migrar`, `db:vincular`, `db:importar` com e-mail), containers (volume novo, `down -v` apaga chaves e dados), comandos, arquitetura e limitações. Incluir: **backup exige o banco e a pasta de chaves**, com os comandos; as tabelas antigas continuam com texto claro até serem apagadas; o autosave gera uma versão por gravação.
- [ ] **Step 5: Verificar.** `docker compose config -q` pelo WSL, `npm run lint`. A stack isolada é executada pelo controlador.
- [ ] **Step 6: Commit** `feat: stack com volume de chaves e app sem superusuário`
