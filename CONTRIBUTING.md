# Como contribuir

Comandos, organização do código e padrões do projeto. A visão geral está no [README](README.md), e a configuração de login, banco e containers, no [guia de operação](docs/operacao.md).

- [Fluxo de contribuição](#fluxo-de-contribuição)
- [Comandos](#comandos)
- [Estrutura do código](#estrutura-do-código)
- [Motor de cálculo](#motor-de-cálculo)
- [Design system](#design-system)
- [Boas práticas](#boas-práticas)

## Fluxo de contribuição

1. Crie uma branch a partir de `main` (`feat/...`, `fix/...`, `docs/...`).
2. Commits pequenos e descritivos, em português.
3. Abra um pull request com o que mudou, por quê e como foi verificado.
4. `main` é protegida (somente leitura, inclusive para administradores): o merge exige liberar a proteção e reativá-la em seguida.

## Comandos

| Comando | Função |
| --- | --- |
| `npm run dev` | Interface em desenvolvimento (porta 3000). Precisa da API |
| `npm run dev:api` | API em desenvolvimento (porta 8000), com as variáveis do `.env.local` |
| `npm run build` | Build de produção |
| `npm run start` | Servir o build de produção da interface. Precisa de `API_URL` e `APP_FRONTEND_URL` definidas e de um proxy, como o Nginx da stack, que leve `/api` e `/auth` à API |
| `npm run test` | Testes unitários, de componentes e golden (Vitest) |
| `npm run lint` | Análise estática (ESLint) |
| `npm run typecheck` | Verificação de tipos (TypeScript) |
| `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src` | Testes, análise estática e tipos da API, na pasta `backend/` |
| `docker compose up -d postgres` | Sobe só o PostgreSQL local (porta 5432), para o `npm run dev:api` |
| `docker compose up -d --build --wait` | Sobe a stack completa: Nginx, 3 réplicas da API, 2 do Next.js, PostgreSQL com pgvector e pgAdmin |
| `bash scripts/smoke-stack.sh` | Teste de fumaça da stack em containers |
| `npm run db:migrar` | Aplica as migrações em `DATABASE_URL` (superusuário), prepara as chaves e converte os planos das tabelas antigas |
| `npm run db:vincular -- <e-mail> <id>` | Dá a uma pessoa um plano sem dono |
| `npm run db:administrador -- <e-mail> [--retirar]` | Define ou retira um administrador do CriarCE |
| `npm run db:importar -- [e-mail]` | Importa os planos de `PLANS_DIR`, para a pessoa ou sem dono, e o portfólio da tela de entrada para o banco |
| `node scripts/criar-plano-exemplo.mjs` | Cria um plano de exemplo pela API (com o login ativo, usa a sessão de `CRIARCE_SESSAO`) |
| `pwsh scripts/gerar-golden.ps1 -Cenario <nome>` | Recalcula um cenário no Excel e grava a fixture |
| `python scripts/dump-formulas.py <xlsx> <pasta>` | Exporta as fórmulas da planilha por aba |

**Migração nova.** Crie `backend/migracoes/NNNN_nome.sql`, com `--> statement-breakpoint` entre os comandos, e acrescente a entrada correspondente em `backend/migracoes/meta/_journal.json`, com `tag` igual ao nome do arquivo sem `.sql` e `when` maior que o da anterior. Nunca edite uma migração já aplicada; crie outra.

## Estrutura do código

```
src/
├── app/                 rotas (App Router): entrada, (dashboard) com planos e telas, saude/
├── components/
│   ├── layout/          shell: menu, gaveta móvel, topo, navegação entre telas
│   ├── shared/          campos de moeda e percentual, tabela editável, cartões
│   └── ui/              componentes base (shadcn/ui sobre Base UI)
├── engine/              motor de cálculo puro, tabelas da planilha e testes golden
├── features/            domínios: entrada, jornada, estratégico, mercado, financeiro, plano
├── stores/              estado do plano em edição (Zustand)
└── lib/                 etapas, formatadores pt-BR, utilitários
backend/
├── src/criarce/
│   ├── login/           Google, e-mail e senha, sessões e Bearer
│   ├── planos/          rotas, schema (Pydantic) e repositório
│   ├── seguranca/       chaves, cifra e contas
│   ├── operacao/        comandos migrar, importar e vincular
│   └── *.py             app, configuração, banco, idempotência, portfólio e erros
├── migracoes/           migrações SQL do banco, aplicadas pelo `db:migrar`
└── tests/               suíte Python e casos de paridade com o TypeScript
docker/                  configuração do Nginx, do PostgreSQL e do pgAdmin
scripts/                 smoke da stack, plano de exemplo e geradores
reference/               planilha original, fórmulas exportadas e cenários golden
docs/                    cálculos, tokens, guia, design e planos
```

**Caminho de uma edição**

```mermaid
flowchart LR
  UI["Telas<br/>React Hook Form + Zod"] -->|atualizarSecao| Store["Zustand<br/>usePlanStore"]
  Store -->|calcularPlano| Engine["Motor<br/>src/engine"]
  Engine -->|ResultadoPlano| Store
  Store -->|autosave 800 ms| Query["TanStack Query"]
  Query -->|"PATCH /api/plans/:id/sections/:secao<br/>com Bearer"| Proxy["Nginx<br/>(npm run dev: Next.js)"]
  Proxy --> API["FastAPI<br/>backend/"]
  API --> Pg[("PostgreSQL<br/>planos cifrados")]
```

**Decisões que sustentam a arquitetura**

- **Uma fonte para os números.** Telas nunca recalculam; leem `resultado` do store, produzido por `calcularPlano`.
- **Uma API, um dono dos dados.** Só a FastAPI acessa o banco e as chaves. No navegador, `ClientePlanos` escolhe entre a API e o `localStorage` (demonstração estática).
- **Sessão e Bearer.** A interface troca o cookie de sessão por um Bearer de 10 minutos em `POST /auth/token`. As rotas de planos aceitam apenas o Bearer, conferido com a sessão a cada pedido: sair vale na hora.
- **Validação nas duas pontas.** Os schemas Zod validam os formulários, e os modelos Pydantic, o corpo das requisições. Casos de paridade no CI conferem que os dois aceitam e recusam o mesmo.
- **Escrita segura.** Conteúdo, versão, histórico e auditoria na mesma transação. Ids validados contra path traversal.
- **Isolamento por conta.** Cada consulta aos planos roda com um papel restrito, e a RLS do PostgreSQL limita as linhas à conta da sessão. Detalhes na [política de idempotência](docs/superpowers/specs/2026-12-22-politica-idempotencia-criarce.md).

**Demonstração estática.** O workflow `.github/workflows/pages.yml` a publica a cada push na `main`. Para gerar localmente, rode `npx next build` com `GITHUB_PAGES=1` e veja a pasta `out/`.

## Motor de cálculo

- Ordem de dependência: investimento e pessoal, faturamento e custos, tributos, financiamento, DRE, projeção de 5 anos e indicadores.
- **Golden master:** três cenários (Simples, Lucro Presumido e MEI) recalculados pelo Excel; cada célula é comparada com `toBeCloseTo(valor, 2)`.
- **Fidelidade acima de correção:** erros conhecidos da planilha (ICMS do Paraná, limite do MEI de R$ 81 mil, datas somadas em dias) são reproduzidos e documentados em [`docs/calculos.md`](docs/calculos.md), cada regra com sua célula de origem.
- Razões indefinidas viram `null` e aparecem como `n/d`; o motor nunca devolve `NaN` nem lança erro para um plano válido.

## Design system

- **Marca:** logo original do CriarCE, azul `#2AAAE2`, verde Ceará `#0F8E4A` e o vermelho da marca reservado ao logo.
- **Tokens:** primitivos e semânticos por tema em [`docs/tokens.json`](docs/tokens.json). As cores são espelhadas em `src/app/globals.css`, e as durações e a pílula são aplicadas por classes do Tailwind; componentes usam só tokens semânticos.
- **Temas:** entrada sempre preta, como o portfólio; app claro por padrão, com tema escuro opcional.
- **Movimento:** curva `cubic-bezier(.4,0,.2,1)`, durações de 150 a 700 ms, tudo desligado com `prefers-reduced-motion`.
- **Responsivo:** verificado em 360, 768, 1024 e 1440 px; abaixo de 1024 px o menu vira gaveta e as ações ficam fixas no rodapé.

## Boas práticas

**Código**
- TypeScript `strict`, sem `any`, e Python com `mypy --strict`; nomes de domínio em português (linguagem ubíqua), termos de framework em inglês.
- Funções curtas, early returns, ternário só em linha única e nunca aninhado.
- Uma responsabilidade por arquivo; regras de negócio no motor, não nos componentes.

**Testes**
- TDD nas mudanças de comportamento: teste que falha, implementação mínima, teste verde.
- Mudança no motor exige teste golden ou derivação manual documentada no próprio teste.
- Antes de abrir PR: `npm run test`, `npm run lint`, `npm run typecheck` e `npm run build` limpos e, se `backend/` mudou, `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`.

**Interface e acessibilidade**
- Contraste WCAG AA (verificado em `tokens.test.ts`), foco visível, alvos de toque de 44 px.
- Todo campo com rótulo; erros anunciados com `aria-invalid` e `role="alert"`.
- Texto da interface em português do Brasil, sem travessão; moeda `R$ 1.234,56`, percentual `12,50%`.

**Segurança**
- Nenhum segredo no repositório; configuração por variáveis de ambiente.
- Entrada validada com Pydantic na API; ids de plano restritos a `[a-zA-Z0-9_-]`.
