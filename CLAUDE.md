@AGENTS.md

# CriarCE, Plano de Negócios e Jornada Hard

App para startups do CriarCE: plano de negócios (motor que reproduz a planilha original), jornada de 11 fases, equipes, mentores, documentos com envio e parecer, Lista de Compras com pesquisa de preços e sugestões de IA com RAG.

Visão geral em `README.md`, comandos e padrões em `CONTRIBUTING.md`, operação em `docs/operacao.md`, regras de cálculo em `docs/calculos.md`, especificações vigentes em `docs/superpowers/specs/`. Leia o trecho que a tarefa toca antes de mudar código; não duplique essas fontes aqui.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Interface | Next.js 16.5 (App Router, Turbopack, `src/proxy.ts` no lugar de middleware), React 19.3, TypeScript strict, Tailwind 4, shadcn/ui sobre Base UI, Phosphor |
| Estado e formulários | Zustand (`src/stores/`), TanStack Query, React Hook Form + Zod 4, Recharts |
| API | Python 3.12, FastAPI, asyncpg (SQL puro, sem ORM), Pydantic, PyJWT, cryptography, OpenAI, uv |
| Dados | PostgreSQL 17 + pgvector, RLS por conta, planos cifrados (envelope), migrações SQL em `backend/migracoes/` |
| IA | Airflow + MinIO em `ingestao/airflow/` (perfil `ia-ingestao`), base `criarce_ia` lida por `criarce/ia/` |
| Infra | Docker Compose (Nginx, 3 réplicas da API, 2 do Next), GitHub Actions (`ci.yml`, `pages.yml`), Node 26 (`.nvmrc`) |

## Comandos

```bash
npm run dev            # interface, porta 3000 (precisa da API)
npm run dev:api        # API, porta 8000, lê .env.local
docker compose up -d postgres
npm run test && npm run lint && npm run typecheck && npm run build
cd backend && uv run pytest && uv run ruff check && uv run mypy --strict src
npx tsx scripts/gerar-paridade.ts      # após mudar schemas do plano, jornada, lista, textos ou completude
npx tsx scripts/gerar-catalogo-ia.ts   # após mudar orientações ou seções que a IA usa
docker compose up -d --build --wait && bash scripts/smoke-stack.sh
```

O CI falha se `backend/tests/paridade/` ou `backend/src/criarce/ia/catalogo.json` divergirem do gerado: rode os geradores e commite a saída.

## Mapa do código

- `src/app/`: rotas finas. `(dashboard)/planos/[id]/*` são as telas do plano; `jornada`, `documentos`, `equipe`, `mentor`, `administracao`, `entrar`, `convite`. `page.demo.tsx` só entra na demonstração estática.
- `src/features/<dominio>/`: regra de UI por domínio. Padrão: `cliente-*.ts` (HTTP), `schema.ts` (Zod), `tipos.ts`, `components/`, `__tests__/`. `prototipo/` é o backend em `localStorage` da demonstração (`modoDemo`).
- `src/engine/`: motor de cálculo puro (`calcularPlano`), tabelas da planilha e testes golden. Sem React, sem I/O.
- `src/stores/`: `usePlanStore` (plano aberto, conflitos, autosave), listas e textos.
- `src/lib/api.ts`: `fetchApi`/`gravarApi` com Bearer em memória, renovação única e repetição em 401. Todo HTTP passa por aqui.
- `src/components/{ui,shared,layout}`: base, campos de domínio (moeda, percentual, tabela) e shell.
- `backend/src/criarce/<contexto>/`: `rotas.py` (HTTP), `repositorio.py` (SQL), `schema.py` (Pydantic), módulos de regra. Contextos: `login`, `planos`, `jornada`, `documentos`, `lista`, `equipes`, `convites`, `mentor`, `administracao`, `ia`, `seguranca`, `operacao` (CLI de `npm run db:*`).
- `backend/src/criarce/{app,banco,erros,idempotencia,config,auditoria}.py`: núcleo transversal.

**Fluxo de uma edição:** formulário (RHF + Zod) → `atualizarSecao` → `calcularPlano` → store → autosave de 800 ms (`ATRASO_AUTOSAVE_MS`) → `PATCH /api/plans/:id/sections/:secao` com `Idempotency-Key` e versão base → Nginx → FastAPI → `idempotencia.executar` (claim, efeito, ledger, outbox, auditoria na mesma transação) → PostgreSQL com papel restrito e RLS → resposta com `Plano-Versao`.

## Regras obrigatórias

### Processo
- Antes de qualquer decisão de produto (tela, texto, fluxo, API, dados, erro), siga a skill `alinhar-design-system` (`AGENTS.md`). O design system "Jornada Hard" vence divergências.
- Branch `feat/`, `fix/`, `docs/` a partir de `main`; commits pequenos em português, no formato `tipo: descrição` do histórico.
- TDD em mudança de comportamento. Bug corrigido leva teste que falhava antes.
- Antes de concluir: os quatro comandos npm limpos e, se `backend/` mudou, pytest, ruff e mypy strict.

### Estilo de código
- Nomes de domínio em português (linguagem ubíqua: plano, seção, parecer, envio, equipe, representante, vínculo); termos de framework em inglês.
- Código direto: funções curtas, early return, desestruturação, ternário em linha única e nunca aninhado. Sem metaprogramação, wrapper ou abstração sem segundo uso.
- Um arquivo, uma responsabilidade. Comentário só para o porquê que o código não mostra, em uma linha, em português.
- Sem `any` no TypeScript; `mypy --strict` sem `type: ignore` novo sem justificativa na mesma linha.
- Imutabilidade: store e engine devolvem objetos novos; dataclass nova do backend nasce `frozen=True`, como as demais.

### Domínio e camadas
- Telas nunca recalculam: leem `resultado` do store. Regra de negócio vai para `src/engine/` ou para o módulo de regra do backend, nunca para componente ou `rotas.py`.
- Mudança no motor exige teste golden (`src/engine/__tests__/fixtures/`) ou derivação manual no próprio teste. Fidelidade à planilha acima de correção: erros conhecidos são reproduzidos e documentados em `docs/calculos.md` com a célula de origem.
- O motor nunca devolve `NaN` nem lança para plano válido: razão indefinida é `null`, exibida como `n/d`.
- Rotas só traduzem HTTP; SQL fica em `repositorio.py`. Dependências entram por `Depends` (`AcessoStartup`, `AcessoMentor`, `AcessoCriarce`, `AcessoIa`) e por `request.app.state` (pool, http, sugestões, preços).
- Novo acesso a dados de pessoa usa `com_conta`, `com_provisionamento`, `assumir_mentor` ou `assumir_fila` de `banco.py`. Nunca consulte tabelas de planos fora de um papel com RLS.
- Escrita que muda documento passa por `idempotencia.executar`, com efeito, ledger, evento e auditoria na mesma transação.

### Contratos de API
- Validação nas duas pontas: Zod no formulário, Pydantic no corpo. Mudou um, mude o outro e regenere a paridade.
- Erro é sempre `{"erro": "<texto para a tela>"}`, com `motivo` em `Conflito` e `campo` em `CampoInvalido`. Crie exceção em `erros.py` e registre o tratador em `app.py`; nunca devolva detalhe do FastAPI ou do PostgreSQL.
- Gravação idempotente exige `Idempotency-Key` (`[A-Za-z0-9:_-]{16,128}`); reenvio do mesmo corpo repete a chave. 409 com `motivo` é conflito de versão; 202 é pendente; 429 e 409 de andamento levam `Retry-After`.
- Rota nova de `/api/documentos/...` com segmento fixo entra antes de `rotas_dos_documentos` em `app.py`.
- Respostas da API são `Cache-Control: no-store`. Não mude isso.

### Banco
- Migração nova: `backend/migracoes/NNNN_nome.sql` com `--> statement-breakpoint` entre comandos e entrada em `meta/_journal.json` (`tag` = nome sem `.sql`, `when` maior que o anterior). Nunca edite migração aplicada.
- Tabela nova com dado de conta nasce com RLS e grants só aos papéis que precisam (`app_agent_rw`, `app_provisioning_rw`, `app_mentor_ro`, `app_outbox_worker`). Teste o isolamento em `backend/tests/test_isolamento.py`.
- Testes do backend usam Postgres real (`TEST_DATABASE_URL`); não troque por mock de banco.

### Segurança e privacidade
- Nenhum segredo no repositório nem em log. Configuração só por variável de ambiente, documentada em `.env.example`. Não leia nem commite `.env`/`.env.local`.
- `config.py` recusa a partida com configuração incompleta; variável obrigatória nova entra lá e no `.env.example`.
- Log usa `logging.getLogger("criarce")` com `sem_mensagem(erro)`: nome e código, nunca mensagem do PostgreSQL, e-mail, conteúdo de plano ou URL com senha.
- Bearer só em memória (`src/lib/api.ts`), nunca em `localStorage`. `src/proxy.ts` só confere presença do cookie; quem autoriza é a API.
- Ids de plano restritos a `[a-zA-Z0-9_-]`. Respostas de autorização não revelam se o recurso existe (`SemVinculo`, `SoRepresentante`).
- Texto enviado à IA passa por `ia/mascarar.py` e exige consentimento (`ia/consentimento.py`); a IA é opcional e o app funciona sem ela.

### Interface
- Componentes usam só tokens semânticos (`docs/tokens.json`, espelhados em `src/app/globals.css`); contraste AA verificado em `src/app/__tests__/tokens.test.ts`.
- Todo campo com rótulo; erro com `aria-invalid` e `role="alert"`; foco visível; alvo de toque de 44 px; animações desligadas com `prefers-reduced-motion`.
- Responsivo em 360, 768, 1024 e 1440 px. Texto em pt-BR, sem travessão; moeda `R$ 1.234,56`, percentual `12,50%` via `src/lib/formatters.ts`.
- Recurso novo de cliente funciona também em `modoDemo` (`src/features/prototipo/`) ou declara por que não.

## Diretrizes de evolução (só quando a necessidade aparecer)

- Arquitetura atual é monólito modular com bounded contexts por pasta. Não extraia microsserviço, fila externa, CQRS ou event sourcing; o outbox em `ledger.outbox_events` com o vigia de `documentos/avisos.py` já cobre os efeitos assíncronos.
- Logs ainda são texto simples: adote formato estruturado e `correlation_id` de ponta a ponta quando houver coletor de logs em produção.
- Rate limit hoje é por regra de domínio (`LimiteDeEnvios`, `ia/limite.py`); limite global vai no Nginx quando houver exposição pública.
- Feature flag: hoje a ausência de variável (`OPENAI_API_KEY`, `RESEND_API_KEY`, `SERPER_API_KEY`) desliga o recurso com degradação graciosa. Mantenha esse padrão até haver necessidade de flag por conta.
- Versionamento de API (`/api/v2`) só quando houver cliente fora deste repositório.
- Meta de cobertura: não há medição hoje. Se adotar, comece por `src/engine/` e `backend/src/criarce/` sem reduzir o que existe.
