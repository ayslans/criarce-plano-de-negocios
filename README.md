<div align="center">

<img src="public/logo-criarce.webp" alt="CriarCE" width="96" />

# CriarCE · Plano de Negócios

**Plano de negócios guiado para as startups de hardware incubadas no CriarCE**, programa da Secitece (Secretaria da Ciência, Tecnologia e Educação Superior do Ceará).

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)
![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-Base_UI-000000?logo=shadcnui&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-5-433E38)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)
![React Hook Form](https://img.shields.io/badge/React_Hook_Form-7-EC5990?logo=reacthookform&logoColor=white)
![Recharts](https://img.shields.io/badge/Recharts-3-22B5BF)
![Vitest](https://img.shields.io/badge/Vitest-785_testes-6E9F18?logo=vitest&logoColor=white)
![Node](https://img.shields.io/badge/Node-26-5FA04E?logo=nodedotjs&logoColor=white)

</div>

---

## Sumário

- [Visão geral](#visão-geral)
- [Funcionalidades](#funcionalidades)
- [Começando](#começando)
- [Banco de dados](#banco-de-dados)
- [Containers](#containers)
- [Comandos](#comandos)
- [Arquitetura](#arquitetura)
- [Motor de cálculo](#motor-de-cálculo)
- [Design system](#design-system)
- [Boas práticas](#boas-práticas)
- [Fluxo de contribuição](#fluxo-de-contribuição)
- [Documentação](#documentação)
- [Limitações conhecidas](#limitações-conhecidas)

---

## Visão geral

O aplicativo transforma a planilha SEBRAE de plano de negócios (48 abas) em uma experiência web guiada, em seis etapas: **Identificação, Mercado, Marketing, Operacional, Financeiro e Parecer**. Cada tela salva sozinha, os cálculos são refeitos a cada edição e o plano termina em um relatório pronto para imprimir ou salvar em PDF.

O motor financeiro reproduz a planilha **ao centavo**, validado contra valores recalculados pelo próprio Excel.

## Funcionalidades

| Área | O que oferece |
| --- | --- |
| Entrada | Tela no estilo do portfólio [criarce.info](https://criarce.info), com as startups reais do programa |
| Bloco estratégico | Sumário, mercado, clientes, fornecedores, concorrentes, matriz FOFA, marketing e operação |
| Bloco financeiro | Investimentos, faturamento, mão de obra, custos, tributos (MEI, Simples, Presumido e Real), financiamento e projeção de 5 anos |
| Indicadores | DRE expansível, ponto de equilíbrio, payback, TIR, VPL, cenários e parâmetros editáveis |
| Avaliação | Nota do consultor por tela (Regular, Bom ou Ótimo) e parecer final |
| Relatório | Versão para impressão com checklist do que falta preencher |
| Experiência | Salvamento automático, tema claro e escuro, layout para celular, tablet e computador, orientação (i) em cada seção |

## Começando

**Requisitos:** Node 26 e npm 12.

```powershell
npm install
npm run dev
```

O app abre em `http://localhost:3000`, na tela de entrada. A entrada é de demonstração: qualquer e-mail válido e senha preenchida levam à lista de planos.

**Plano de exemplo.** Com o servidor rodando, crie um plano fictício completo:

```powershell
node scripts/criar-plano-exemplo.mjs
```

**Onde ficam os dados.** Cada plano é um arquivo JSON em `data/plans` (fora do Git). Para usar outra pasta, defina `PLANS_DIR` antes de iniciar o servidor.

**Demonstração online.** Uma versão estática roda no GitHub Pages: <https://ayslans.github.io/criarce-plano-de-negocios/>. Sem servidor, os planos ficam salvos no navegador de quem usa (até 12 por navegador). A publicação acontece a cada push na `main` pelo workflow `.github/workflows/pages.yml`; para gerar localmente, rode `npx next build` com `GITHUB_PAGES=1` e veja a pasta `out/`.

## Banco de dados

**Quando usar cada um.** Sem `DATABASE_URL`, o app grava arquivos JSON em `data/plans`: é o caminho mais simples para desenvolver e para um único servidor. Com `DATABASE_URL`, os planos ficam em PostgreSQL, indicado para mais de uma instância ou para quem precisa de backup e consulta em SQL. O contrato `PlanRepository` é o mesmo nos dois casos.

**Usando PostgreSQL localmente**

```powershell
Copy-Item .env.example .env.local
docker compose up -d postgres
$env:DATABASE_URL = "postgres://criarce:criarce@localhost:5432/criarce"
npm run db:migrar
npm run dev
```

Em um banco novo, rode `npm run db:migrar` antes de `npm run start`; sem as tabelas o app responde 500. O `drizzle-kit` é devDependency, então execute as migrações onde as dependências de desenvolvimento estão instaladas (por exemplo, na etapa de deploy ou no CI), não na imagem de produção.

O `.env.example` traz a `DATABASE_URL` do banco do `docker-compose.yml` comentada (descomente para o `npm run dev` usar o Postgres). O Next.js lê o `.env.local` sozinho; os comandos `db:*` leem só o ambiente do terminal, por isso a variável é definida no passo acima. Se o banco estiver fora do ar, a API responde 503 com uma mensagem clara, sem trocar de repositório em silêncio.

**Migrando os planos existentes.** Com `DATABASE_URL` definida, rode `npm run db:importar`. O comando lê `PLANS_DIR`, pode ser repetido sem duplicar e não sobrescreve um plano que já esteja mais novo no banco. Ele também grava na tabela `startups_portfolio` as startups exibidas na tela de entrada.

**Modelo híbrido.** Quatro tabelas:
- `planos` guarda identificação, empresa, datas e a versão do schema, para listar sem abrir documentos.
- `plano_secoes` guarda cada seção do plano como `jsonb`, validada por Zod antes de gravar.
- `plano_avaliacoes` guarda a nota de cada bloco, uma linha por bloco.
- `startups_portfolio` guarda os metadados das fotos da tela de entrada (nome, segmento, descrição, arquivo e ordem). Os arquivos ficam em `public/portfolio`; sem banco, ou com a tabela vazia, a tela usa a lista padrão do código.

**Testes.** `npm run test` usa PGlite (Postgres em memória), sem Docker e sem rede. No CI, o job `contrato-postgres` roda o mesmo contrato num PostgreSQL 17 real, com `TEST_DATABASE_URL` e `npx vitest run src/server --no-file-parallelism`.

Atenção: com `TEST_DATABASE_URL`, os testes esvaziam todas as tabelas a cada execução. Por segurança, o nome do banco precisa terminar em `_test` e a URL deve ser diferente de `DATABASE_URL`; caso contrário os testes se recusam a rodar. Para testar localmente, crie um banco separado no Postgres do `docker-compose.yml`:

```powershell
docker compose exec postgres psql -U criarce -c "create database criarce_test"
$env:TEST_DATABASE_URL = "postgres://criarce:criarce@localhost:5432/criarce_test"
npx vitest run src/server --no-file-parallelism
```

Os arquivos rodam em série porque cada teste limpa as tabelas.

## Containers

```
            navegador
                |
        Nginx (127.0.0.1:8080)      pgAdmin (127.0.0.1:5050)
       least_conn, repassa Host           |
        /        |        \               |
    app #1    app #2    app #3            |
        \        |        /               |
     PostgreSQL + pgvector (127.0.0.1:5432)
```

O `migrar` roda uma vez e aplica as migrações; o `app` só inicia depois do banco saudável e da migração concluída. As réplicas não publicam porta: todo o tráfego passa pelo Nginx, que reparte as requisições pela réplica com menos conexões e limita o corpo a 2 MB.

**Subindo no WSL** (Docker instalado na distribuição, sem Docker Desktop):

```bash
cp .env.example .env   # opcional, só para trocar as senhas do compose (DATABASE_URL fica comentada)
docker compose up -d --build --wait
bash scripts/smoke-stack.sh
```

- App: http://localhost:8080
- pgAdmin: http://localhost:5050 abre direto, sem tela de login (modo desktop, só em 127.0.0.1). O servidor "CriarCE" já vem cadastrado, mas a primeira conexão pede a senha do banco (`POSTGRES_PASSWORD`, padrão `criarce`). O `docker/pgadmin/servers.json` assume usuário e banco `criarce`; ajuste-o se mudar `POSTGRES_USER` ou `POSTGRES_DB`.
- Escalar: `docker compose up -d --scale app=5`
- Parar: `docker compose down` (mantém os dados; `-v` apaga o volume `criarce_criarce-pgdata`)

Trocar `POSTGRES_PASSWORD` com o volume já criado não altera a senha do banco: rode `docker compose down -v` (apaga os dados) ou `ALTER USER` no Postgres.

A extensão `vector` é criada por um script de inicialização, que só roda em volume vazio. Em um volume já existente, crie a extensão manualmente com `create extension vector`.

Para desenvolver com `npm run dev`, suba só o banco com `docker compose up -d postgres`; o `docker compose up -d` sem argumentos constrói e sobe a stack inteira.

## Comandos

| Comando | Função |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run start` | Servir o build de produção |
| `npm run test` | Testes unitários, de componentes e golden (Vitest) |
| `npm run lint` | Análise estática (ESLint) |
| `npm run typecheck` | Verificação de tipos (TypeScript) |
| `docker compose up -d postgres` | Sobe só o PostgreSQL local (porta 5432), para o `npm run dev` |
| `docker compose up -d --build --wait` | Sobe a stack completa: Nginx, 3 réplicas, PostgreSQL com pgvector e pgAdmin |
| `bash scripts/smoke-stack.sh` | Teste de fumaça da stack em containers |
| `npm run db:gerar` | Gera a migração SQL após mudar `src/server/db/schema.ts` |
| `npm run db:migrar` | Aplica as migrações em `DATABASE_URL` |
| `npm run db:importar` | Importa os planos de `PLANS_DIR` e o portfólio da tela de entrada para o banco |
| `node scripts/criar-plano-exemplo.mjs` | Cria um plano de exemplo pela API |
| `pwsh scripts/gerar-golden.ps1 -Cenario <nome>` | Recalcula um cenário no Excel e grava a fixture |
| `python scripts/dump-formulas.py <xlsx> <pasta>` | Exporta as fórmulas da planilha por aba |

## Arquitetura

Monólito modular em Next.js (App Router), organizado por funcionalidade. O motor de cálculo é TypeScript puro, sem React, e é a única fonte dos números exibidos.

```mermaid
flowchart LR
  UI["Telas<br/>React Hook Form + Zod"] -->|atualizarSecao| Store["Zustand<br/>usePlanStore"]
  Store -->|calcularPlano| Engine["Motor<br/>src/engine"]
  Engine -->|ResultadoPlano| Store
  Store -->|autosave 800 ms| Query["TanStack Query"]
  Query -->|PATCH /api/plans/:id/sections/:secao| API["Route Handlers"]
  API --> Repo["PlanRepository"]
  Repo -->|sem DATABASE_URL| Arq["Arquivos JSON<br/>data/plans"]
  Repo -->|com DATABASE_URL| Pg[("PostgreSQL<br/>Drizzle")]
```

```
src/
├── app/                 rotas (App Router): entrada, (dashboard) com planos e telas, api/
├── components/
│   ├── layout/          shell: menu, gaveta móvel, topo, navegação entre telas
│   ├── shared/          campos de moeda e percentual, tabela editável, cartões
│   └── ui/              componentes base (shadcn/ui sobre Base UI)
├── engine/              motor de cálculo puro, tabelas da planilha e testes golden
├── features/            domínios: entrada, estratégico, mercado, financeiro, plano
├── server/              PlanRepository: arquivo (gravação atômica) e PostgreSQL (db/, Drizzle)
├── stores/              estado do plano em edição (Zustand)
└── lib/                 etapas, formatadores pt-BR, utilitários
reference/               planilha original, fórmulas exportadas e cenários golden
docs/                    cálculos, tokens, guia, design e planos
```

**Decisões que sustentam a arquitetura**

- **Uma fonte para os números.** Telas nunca recalculam; leem `resultado` do store, produzido por `calcularPlano`.
- **Persistência trocável.** As rotas falam com a interface `PlanRepository`; arquivo e PostgreSQL implementam o mesmo contrato e a escolha vem de `DATABASE_URL`, sem tocar nas telas. No navegador, `ClientePlanos` escolhe entre a API e o `localStorage` (demonstração estática).
- **Validação nas duas pontas.** Os mesmos schemas Zod validam formulários e o corpo das requisições.
- **Escrita segura.** Gravação atômica (arquivo temporário e `rename`), fila por plano e ids validados contra path traversal.

## Motor de cálculo

- Ordem de dependência: investimento e pessoal, faturamento e custos, tributos, financiamento, DRE, projeção de 5 anos e indicadores.
- **Golden master:** três cenários (Simples, Lucro Presumido e MEI) recalculados pelo Excel; cada célula é comparada com `toBeCloseTo(valor, 2)`.
- **Fidelidade acima de correção:** erros conhecidos da planilha (ICMS do Paraná, limite do MEI de R$ 81 mil, datas somadas em dias) são reproduzidos e documentados em [`docs/calculos.md`](docs/calculos.md), cada regra com sua célula de origem.
- Razões indefinidas viram `null` e aparecem como `n/d`; o motor nunca devolve `NaN` nem lança erro para um plano válido.

## Design system

- **Marca:** logo original do CriarCE, azul `#2AAAE2`, verde Ceará `#0F8E4A` e o vermelho da marca reservado ao logo.
- **Tokens:** primitivos e semânticos por tema em [`docs/tokens.json`](docs/tokens.json), espelhados em `src/app/globals.css`; componentes usam só tokens semânticos.
- **Temas:** entrada sempre preta, como o portfólio; app claro por padrão, com tema escuro opcional.
- **Movimento:** curva `cubic-bezier(.4,0,.2,1)`, durações de 150 a 700 ms, tudo desligado com `prefers-reduced-motion`.
- **Responsivo:** verificado em 360, 768, 1024 e 1440 px; abaixo de 1024 px o menu vira gaveta e as ações ficam fixas no rodapé.

## Boas práticas

**Código**
- TypeScript `strict`, sem `any`; nomes de domínio em português (linguagem ubíqua), termos de framework em inglês.
- Funções curtas, early returns, ternário só em linha única e nunca aninhado.
- Uma responsabilidade por arquivo; regras de negócio no motor, não nos componentes.

**Testes**
- TDD nas mudanças de comportamento: teste que falha, implementação mínima, teste verde.
- Mudança no motor exige teste golden ou derivação manual documentada no próprio teste.
- Antes de abrir PR: `npm run test`, `npm run lint`, `npm run typecheck` e `npm run build` limpos.

**Interface e acessibilidade**
- Contraste WCAG AA (verificado em `tokens.test.ts`), foco visível, alvos de toque de 44 px.
- Todo campo com rótulo; erros anunciados com `aria-invalid` e `role="alert"`.
- Texto da interface em português do Brasil, sem travessão; moeda `R$ 1.234,56`, percentual `12,50%`.

**Segurança**
- Nenhum segredo no repositório; configuração por variáveis de ambiente.
- Entrada validada com Zod no servidor; ids de plano restritos a `[a-zA-Z0-9_-]`.

## Fluxo de contribuição

1. Crie uma branch a partir de `main` (`feat/...`, `fix/...`, `docs/...`).
2. Commits pequenos e descritivos, em português.
3. Abra um pull request com o que mudou, por quê e como foi verificado.
4. `main` é protegida (somente leitura, inclusive para administradores): o merge exige liberar a proteção e reativá-la em seguida.

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [`docs/calculos.md`](docs/calculos.md) | Cada fórmula do motor, com id e célula de origem |
| [`docs/tokens.json`](docs/tokens.json) | Tokens de cor, tipografia e movimento |
| [`docs/guia-desenvolvimento.md`](docs/guia-desenvolvimento.md) | Guia de desenvolvimento e stack |
| [`docs/superpowers/specs/`](docs/superpowers/specs/) | Documentos de design |
| [`docs/superpowers/plans/`](docs/superpowers/plans/) | Planos de implementação |

## Limitações conhecidas

- **Sem autenticação real:** a entrada é de demonstração; contas, papéis e envio ao consultor ficam para uma próxima etapa.
- **Persistência:** sem `DATABASE_URL`, os planos ficam em arquivos JSON, adequados a um único servidor; para mais de uma instância, use PostgreSQL.
- **Legislação da planilha:** regras tributárias desatualizadas são mantidas por fidelidade e listadas em `docs/calculos.md`.

---

<div align="center">

Governo do Ceará · Secitece · CriarCE

<sub>Fotos e nomes das startups do portfólio usados com autorização. Repositório privado.</sub>

</div>
