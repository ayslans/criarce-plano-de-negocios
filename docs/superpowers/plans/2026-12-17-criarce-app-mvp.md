# App Plano de Negócios CriarCE (MVP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar a planilha SEBRAE `Plano-de-Negocios-2026.xlsx` (48 abas) em um app web Next.js com motor financeiro fiel à planilha, telas guiadas por etapa, autosave e relatório imprimível, na identidade visual CriarCE.

**Architecture:** Monólito Next.js (App Router) organizado por funcionalidade. O motor de cálculo (`src/engine/`) é TypeScript puro, sem dependência de React, validado por testes golden master gerados a partir da própria planilha recalculada no Excel. Estado de edição no Zustand, persistência via TanStack Query contra Route Handlers que gravam JSON em disco atrás de uma interface `PlanRepository` (troca futura por banco sem tocar nas telas).

**Tech Stack:** Next.js (App Router, versão estável mais recente), TypeScript `strict`, Tailwind CSS, shadcn/ui, `@phosphor-icons/react`, React Hook Form + `@hookform/resolvers`, Zod, Zustand, TanStack Query, Recharts, Vitest + Testing Library, Excel via COM (PowerShell) só para gerar fixtures.

**Spec:** guia de desenvolvimento do usuário (enviado em 2026-12-17, preservado em `docs/guia-desenvolvimento.md` pela Task 1) e `docs/superpowers/specs/2026-12-14-criarce-plano-de-negocios-design.md` (design system, mapa de telas, pontos de atenção). Onde divergem, o guia vale para stack e estrutura de código; o design doc vale para identidade visual, textos e etapas.

## Global Constraints

- Ambiente: Windows, Node 26, npm 12, Git 2.56. Git Bash está quebrado nesta máquina: todo comando roda em PowerShell. Excel instalado em `C:\Program Files\Microsoft Office\root\Office16\EXCEL.EXE`.
- App na raiz do repositório (`package.json` na raiz). Código em `src/`. `.superpowers/` e `data/` no `.gitignore`.
- TypeScript `strict: true`, sem `any` explícito. ESLint do Next sem erros. `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build` passam ao fim de cada task.
- Estilo de código: expressivo e direto, early returns, ternário de uma linha para atribuição simples, nunca ternário aninhado, funções curtas.
- Linguagem ubíqua em português nos nomes de domínio (`faturamento`, `custoFixo`, `regimeTributario`); termos técnicos de framework em inglês.
- Motor fiel à planilha: mesma fórmula, mesmos erros conhecidos. Igualdade golden com tolerância de centavo: `expect(valor).toBeCloseTo(esperado, 2)`. Divergências legais (ICMS do Paraná, limite MEI R$ 81 mil, datas +31 dias, anos 2 a 5 sem crescimento, faixa do Lucro Real R$ 240 mil) são reproduzidas e registradas em `docs/calculos.md`, nunca corrigidas.
- Valores monetários em reais como `number` (float, como o Excel); arredondamento só na exibição. Razão indefinida (divisão por zero) vira `null` no motor, nunca `NaN` ou `Infinity`.
- UI em português do Brasil, sem travessão (em dash) em nenhum texto; moeda `R$ 1.234,56`; percentual `12,50%`; datas `dd/mm/aaaa`. Razão `null` exibida como `n/d`.
- Cores (design doc 5.1): `preto #000000`, `grafite #1A1D21`, `grafite-900 #111827`, `azul-500 #2AAAE2`, `azul-600 #1679AC`, `vermelho-marca #FF0000` (só logo e brilho), `verde-ceara #0F8E4A`, `negativo #E5484D` claro / `#FF6B6B` escuro, `positivo #0F8E4A` claro / `#3DD68C` escuro. Ação: claro `azul-600` com texto branco; escuro `azul-500` com texto preto. Componentes usam só tokens semânticos.
- Tipografia: Sora 600/700/800 (títulos), Inter 400/500/600/700 (texto), `tabular-nums` em toda coluna de valores.
- Forma: botões e etiquetas em pílula (`999px`), maiúsculo semibold; cards raio 12 px. Brilho bicolor `box-shadow:-5px 5px 10px -2px rgba(42,170,226,.75), 5px -5px 10px -2px rgba(255,0,0,.75)` só em momentos-marco.
- Movimento: `cubic-bezier(.4,0,.2,1)`; 150 ms cor/botão, 300 ms card, 500 ms entrada, 700 ms troca de etapa; hover de card sobe 4 px com borda `azul-500`; hover de botão fundo `verde-ceara`. Tudo desligado sob `prefers-reduced-motion`.
- Acessibilidade WCAG AA: texto 4,5:1, componentes 3:1, foco visível, tabelas financeiras navegáveis por teclado.
- Layout (design doc 5.6): breadcrumb no canto superior esquerdo ("Etapa 5 · Financeiro › DRE"); "Plano de Negócios" + logo `assets/logo-criarce-original.webp` no canto superior direito; menu lateral com 6 etapas e progresso; alternador de tema no rodapé do menu; rodapé com "SEU PLANO QUE IMPULSIONA O CEARÁ" pequeno à esquerda ("IMPULSIONA" em `verde-ceara`) e "Governo do Ceará · Secitece" à direita.
- Fora do MVP (rulings registrados no ledger): login e papéis, fluxo de envio e versões, telas extras T1.03, T2.07, T4.02, T5.08, administração de tabelas T0.04, publicação da página visual. Dados de exemplo são fictícios.

## Review Focus

1. **Plano novo, tudo vazio:** `calcularPlano(planoPadrao())` não pode produzir `NaN`/`Infinity` em nenhum campo; razões ficam `null` e a UI mostra `n/d`. Teste na Task 11.
2. **Faturamento zero ou ausente** em DRE, Sazonalidade (lucratividade mensal) e Indicadores: divisões retornam `null`. Testes nas Tasks 9, 10 e 11.
3. **Valor colado em formato brasileiro** (`"1.234,56"`, `"R$ 10,5"`, `"-300"`, `"abc"`) no `CurrencyInput`/`PercentInput`: converte certo ou rejeita sem quebrar. Teste na Task 2.
4. **Financiamento degenerado:** juros 0, prazo 0, carência maior ou igual ao prazo. Juros 0 segue o Excel (`PMT(0,n,pv) = pv/n`); prazo efetivo ≤ 0 dá parcela 0. Teste na Task 8.
5. **Autosave com falha de rede ou edição durante o salvamento:** o estado continua `dirty`, aparece `WarningCircle` com "Não salvo", e a próxima edição tenta de novo sem perder o que foi digitado. Teste na Task 12.

---

## Mapa de arquivos

```
reference/planilha/Plano-de-Negocios-2026.xlsx   cópia somente leitura da planilha
reference/planilha/formulas/<aba>.txt            dump completo de fórmulas por aba (sem truncar)
reference/cenarios/<cenario>.json                entradas por célula de cada cenário golden
reference/cenarios/saidas.json                   lista de células e nomes definidos capturados
scripts/dump-formulas.py                         gera reference/planilha/formulas
scripts/gerar-golden.ps1                         Excel COM: aplica cenário, recalcula, grava fixture
docs/calculos.md                                 cada fórmula portada: id, origem (aba!célula), divergência
src/app/layout.tsx, globals.css                  fontes, tokens, providers
src/app/(dashboard)/layout.tsx                   shell
src/app/(dashboard)/planos/page.tsx              lista de planos
src/app/(dashboard)/planos/[id]/<etapa>/page.tsx telas
src/app/api/plans/...                            Route Handlers
src/components/ui/                               shadcn
src/components/layout/                           Sidebar, Topbar, Footer, WizardNavigation, ThemeToggle
src/components/shared/                           CurrencyInput, PercentInput, MetricCard, EditableTable, SaveStatus, AvaliacaoConsultor
src/features/{estrategico,mercado,financeiro}/   schemas Zod e formulários por domínio
src/engine/                                      motor puro + tabelas + __tests__ + fixtures
src/stores/usePlanStore.ts
src/lib/{formatters,query-client,etapas}.ts
src/server/plan-repository.ts                    PlanRepository + implementação em arquivo
src/types/business-plan.ts                       reexporta tipos inferidos
```

---

### Task 1: Fundação, tokens e tema

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `vitest.setup.ts`, `.gitignore`, `components.json`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/lib/utils.ts`, `src/components/providers.tsx`, `docs/tokens.json`, `docs/guia-desenvolvimento.md`, `public/logo-criarce.webp`
- Test: `src/app/__tests__/tokens.test.ts`

**Interfaces:**
- Produces: variáveis CSS semânticas `--fundo --superficie --superficie-elevada --borda --texto --texto-suave --acao --acao-texto --acao-hover --foco --positivo --negativo --alerta --info` em `:root` (claro) e `.dark` (escuro), mapeadas no Tailwind como cores (`bg-superficie`, `text-negativo`...); `--ease-padrao`, `--dur-150/300/500/700`; classes `.brilho-marco`, `.titulo-destaque`. `<Providers>` com `QueryClientProvider` e tema (`next-themes`, atributo `class`). Scripts npm: `dev`, `build`, `test` (`vitest run`), `lint`, `typecheck` (`tsc --noEmit`).

- [ ] **Step 1:** `git init`, criar branch `feat/app-mvp` a partir de um commit inicial com `docs/`, `assets/` e `.gitignore` (inclui `.superpowers/`, `data/`, `node_modules/`, `.next/`).
- [ ] **Step 2:** Criar o projeto Next.js na raiz (App Router, TS, Tailwind, ESLint, `src/`, alias `@/*`), inicializar shadcn/ui, instalar `@phosphor-icons/react react-hook-form @hookform/resolvers zod zustand @tanstack/react-query next-themes recharts` e, em dev, `vitest @vitejs/plugin-react jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom`.
- [ ] **Step 3:** Gravar o guia do usuário recebido no dispatch em `docs/guia-desenvolvimento.md`. Gravar `docs/tokens.json` com primitivos, semânticos `claro`/`escuro`, movimento e tipografia (valores das Global Constraints). Copiar o logo para `public/logo-criarce.webp`.
- [ ] **Step 4: Teste que falha** `tokens.test.ts`: lê `docs/tokens.json` e verifica (a) `semanticos.claro.acao === "#1679AC"` e `semanticos.escuro.acao === "#2AAAE2"`; (b) contraste WCAG ≥ 4,5 entre `texto` e `fundo` e entre `acao-texto` e `acao` nos dois temas (implementar `contraste(hexA, hexB): number` no próprio teste com a fórmula de luminância relativa); (c) `globals.css` contém cada nome de variável semântica nos blocos `:root` e `.dark`. Rodar `npm run test`; esperado FAIL.
- [ ] **Step 5:** Implementar `globals.css` (variáveis dos dois temas, fontes Sora e Inter via `next/font/google`, `@media (prefers-reduced-motion: reduce)` zerando transições e animações) e `layout.tsx` com `<html lang="pt-BR">` e `<Providers>`.
- [ ] **Step 6:** `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`; esperado tudo PASS.
- [ ] **Step 7:** Commit `feat: fundação Next.js com tokens CriarCE e dois temas`.

### Task 2: Formatadores e componentes compartilhados

**Files:**
- Create: `src/lib/formatters.ts`, `src/components/shared/CurrencyInput.tsx`, `src/components/shared/PercentInput.tsx`, `src/components/shared/MetricCard.tsx`
- Test: `src/lib/__tests__/formatters.test.ts`, `src/components/shared/__tests__/inputs.test.tsx`

**Interfaces:**
- Produces:
  - `formatarMoeda(v: number | null): string` (`null` → `"n/d"`), `formatarPercentual(v: number | null, casas = 2): string` (recebe fração: `0.125` → `"12,50%"`), `formatarData(d: Date | string): string`, `parseNumeroBR(texto: string): number | null`.
  - `<CurrencyInput value: number onChange(v: number) ...inputProps />` e `<PercentInput value: number /* fração */ onChange(v: number) />`, compatíveis com `Controller` do RHF; exibem formatado fora de foco e editável em foco.
  - `<MetricCard titulo: string valor: string icone: Icon variacao?: number | null tom?: "neutro" | "positivo" | "negativo" />`.

- [ ] **Step 1: Teste que falha** `formatters.test.ts` (normalizar espaço não separável antes de comparar): `formatarMoeda(1234.56) === "R$ 1.234,56"`; `formatarMoeda(-300) === "-R$ 300,00"`; `formatarMoeda(null) === "n/d"`; `formatarPercentual(0.125) === "12,50%"`; `parseNumeroBR("1.234,56") === 1234.56`; `parseNumeroBR("R$ 10,5") === 10.5`; `parseNumeroBR("-300") === -300`; `parseNumeroBR("12,5%") === 12.5`; `parseNumeroBR("abc") === null`; `parseNumeroBR("") === null`.
- [ ] **Step 2: Teste que falha** `inputs.test.tsx`: digitar `1.234,56` no `CurrencyInput` e sair do campo chama `onChange(1234.56)` e mostra `R$ 1.234,56`; colar `abc` mantém o valor anterior e marca `aria-invalid="true"`; `PercentInput` com `12,5` chama `onChange(0.125)`.
- [ ] **Step 3:** Rodar `npm run test`; esperado FAIL. Implementar com `Intl.NumberFormat("pt-BR")`. Rodar de novo; esperado PASS.
- [ ] **Step 4:** Commit `feat: formatadores BR e inputs de moeda e percentual`.

### Task 3: Shell da aplicação e navegação por etapas

**Files:**
- Create: `src/lib/etapas.ts`, `src/app/(dashboard)/layout.tsx`, `src/components/layout/{Sidebar,Topbar,Footer,ThemeToggle,WizardNavigation}.tsx`, `src/components/shared/SaveStatus.tsx`
- Test: `src/components/layout/__tests__/shell.test.tsx`

**Interfaces:**
- Produces:
  - `ETAPAS: readonly Etapa[]` com `type Etapa = { numero: 1|2|3|4|5|6; nome: string; telas: Tela[] }` e `type Tela = { codigo: string; nome: string; slug: string; secao: SecaoPlano }`. As 6 etapas: 1 Identificação, 2 Mercado, 3 Marketing, 4 Operacional, 5 Financeiro, 6 Parecer. Telas do MVP e slugs: `capa` T1.01, `sumario` T1.02; `mercado` T2.01 a T2.06; `fofa` T3.01, `marketing` T3.02 a T3.07; `operacional` T4.01; `financeiro/investimentos` T5.01 e T5.02, `financeiro/faturamento` T5.03, `financeiro/mao-de-obra` T5.04, `financeiro/custos` T5.05 e T5.06, `financeiro/tributos` T5.07, `financeiro/financiamento` T5.09, `financeiro/sazonalidade` T5.11, `financeiro/dre-indicadores` T5.10 e T5.12; `parecer` T6.01, `relatorio` T6.02.
  - `telaPorSlug(slug: string): { etapa: Etapa; tela: Tela } | undefined`; `proximaTela(slug)` e `telaAnterior(slug)`.
  - `<SaveStatus estado: "salvo" | "salvando" | "erro" | "pendente" salvoEm?: Date />` com `CloudCheck` ("Salvo há 2s"), `CloudArrowUp` ("Salvando"), `WarningCircle` ("Não salvo").
  - `<WizardNavigation slug planId />` com "Voltar" e "Salvar e continuar".
  - Tipo `SecaoPlano` vem da Task 5; nesta task declare em `src/lib/etapas.ts` a união literal `"capa" | "sumario" | "mercado" | "fofa" | "marketing" | "operacional" | "financeiro" | "parecer"` e a Task 5 passa a reexportá-la.

- [ ] **Step 1: Teste que falha** `shell.test.tsx`: renderizar o layout com `pathname` `/planos/p1/financeiro/dre-indicadores` (mock de `next/navigation`) e verificar: breadcrumb "Etapa 5 · Financeiro › DRE e indicadores"; seis itens de etapa no menu; imagem com `alt="CriarCE"` e o texto "Plano de Negócios" no topo; rodapé com "SEU PLANO QUE" e "IMPULSIONA" dentro de elemento com classe `text-verde-ceara`; "Governo do Ceará · Secitece"; botão de tema com `aria-label="Alternar tema"`. `proximaTela("sumario")?.tela.slug === "mercado"`. `SaveStatus estado="erro"` mostra "Não salvo".
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar. Menu com progresso por etapa recebido por prop (`progresso: Record<number, number>`), preenchido pela Task 12.
- [ ] **Step 3:** Rodar `npm run test` e `npm run build`; esperado PASS.
- [ ] **Step 4:** Commit `feat: shell com menu de 6 etapas, marca e status de salvamento`.

### Task 4: Referência da planilha e golden master

**Files:**
- Create: `reference/planilha/Plano-de-Negocios-2026.xlsx` (copiado de `C:\Users\Ayslan\Downloads\Plano-de-Negocios-2026 (1).xlsx`), `scripts/dump-formulas.py`, `reference/planilha/formulas/*.txt`, `reference/cenarios/{simples-servicos,presumido-industria,mei-comercio}.json`, `reference/cenarios/saidas.json`, `scripts/gerar-golden.ps1`, `src/engine/__tests__/fixtures/*.json`, `src/engine/__tests__/helpers/celulas.ts`
- Test: `src/engine/__tests__/fixtures.test.ts`

**Interfaces:**
- Produces:
  - Fixture JSON: `{ cenario: string; entradas: Record<string, number | string>; saidas: Record<string, number | string | null> }`, chaves no formato `"Aba!A1"` ou nome definido (`"Faturamento"`, `"InvestimentoTotal"`). Erros do Excel gravados como string (`"#DIV/0!"`).
  - `celulas(fixture): { num(ref: string): number; texto(ref: string): string; bruto(ref: string): number | string | null }` (`num` de célula vazia = 0; lança erro se a referência não existe na fixture).

- [ ] **Step 1:** `dump-formulas.py` (openpyxl, rodar com `python -I` passando caminhos como argumentos) grava um `.txt` por aba com cada célula não vazia como `A1<TAB>valor-ou-fórmula` sem truncar, fórmulas de matriz expandidas pelo texto (`.text`), mais `nomes-definidos.txt` com cada nome e seu destino.
- [ ] **Step 2:** Definir 3 cenários de entradas por célula, com valores fictícios coerentes para uma startup de hardware cearense: `simples-servicos` (Simples Nacional, produtos e serviços, 3 funcionários, sem financiamento); `presumido-industria` (Lucro Presumido, indústria, financiamento 1 com carência 3 e prazo 24, financiamento 2); `mei-comercio` (MEI, só produtos, faturamento abaixo do limite). Cada cenário preenche InvestFixo, PrazosEstoques, Faturamento (produtos e serviços), MaodeObra e pró-labore, CustoFixo, OutrosCVs, seleção de regime nas abas de tributos, Financiamento, Capa!I28 (data de início) e Sazonalidade!C24:N24.
- [ ] **Step 3:** `saidas.json` lista: `DRE!D16:F55`; `Tributos!C8:I33`; `MaodeObra!E9:G21`; `CustoFixo!D9:D62`; `InvestFixo!D9:F61`; `PrazosEstoques!C10:D25`; `Faturamento!E9:G10`; `OutrosCVs!E12:E35,C54`; `Financiamento!C10:F80` mais o bloco dos financiamentos 2 a 4; `Sazonalidade!C9:N21` e o mesmo para `Sazonalidade2` a `Sazonalidade5` (até a linha 22); `Indicadores!C9:G14,C20:C30,F40:F41,F47,C51,F51:F52,C55,F55:F57,J20:M28,C62:F86`; `Plan1!B1:BI10,A15:F15`; todos os nomes definidos usados nessas fórmulas.
- [ ] **Step 4:** `gerar-golden.ps1 -Cenario <nome>`: abre uma cópia temporária do xlsx via `New-Object -ComObject Excel.Application` (`Visible=$false`, `DisplayAlerts=$false`), aplica `entradas`, `CalculateFull()`, lê `saidas` (`.Value2`; erro do Excel vira o texto `.Text`), grava `src/engine/__tests__/fixtures/<cenario>.json`, fecha sem salvar e libera o COM em `finally`. Rodar para os 3 cenários.
- [ ] **Step 5: Teste** `fixtures.test.ts`: cada fixture carrega, `celulas(f).num("DRE!E10") > 0`, e `celulas(f).num("DRE!E55")` é finito. Rodar; esperado PASS.
- [ ] **Step 6:** Criar `docs/calculos.md` com a tabela de divergências do design doc seção 8 e uma seção por módulo do motor (as Tasks 6 a 11 preenchem).
- [ ] **Step 7:** Commit `test: referência da planilha e fixtures golden via Excel`.

### Task 5: Modelo de domínio (Zod)

**Files:**
- Create: `src/features/estrategico/schema.ts`, `src/features/mercado/schema.ts`, `src/features/financeiro/schema.ts`, `src/features/plano/schema.ts`, `src/types/business-plan.ts`
- Test: `src/features/plano/__tests__/schema.test.ts`

**Interfaces:**
- Consumes: `SecaoPlano` de `src/lib/etapas.ts`; dumps de `reference/planilha/formulas/` para nomes e listas de campos de cada aba.
- Produces:
  - `businessPlanSchema` com `{ id: string; nome: string; criadoEm: string; atualizadoEm: string; capa; sumario; mercado: { necessidades; segmentacao; consumidores: { pf; pj }; fornecedores: Fornecedor[]; concorrentes: Concorrente[] }; fofa: { forcas: string[]; fraquezas: string[]; oportunidades: string[]; ameacas: string[] }; marketing: { produto; preco; promocao; comunicacao; distribuicao; forcaVendas }; operacional; financeiro; parecer: { texto: string }; avaliacoes: Record<string, "Regular" | "Bom" | "Ótimo"> }`.
  - `financeiroSchema` com `investimentoFixo` (grupos da InvestFixo, cada um `itens: { descricao: string; valor: number }[]`; grupo "Outros" com taxa por item), `prazosEstoques` (`percentualPrazoVenda`, `diasPrazoVenda`, `percentualPrazoCompra`, `diasPrazoCompra`, `diasEstoque`, `estoqueInicial`), `faturamento` (`produtos[]` e `servicos[]` com quantidade, preço e custo unitário, conforme a aba), `maoDeObra` (`funcionarios: { cargo; quantidade; salario }[]`, `aliquotaEncargos: number | null`, `proLabore`, `aliquotaInssProLabore` padrão `0.11`), `custosFixos` (itens fixos nomeados da CustoFixo e `outros[]`), `outrosCustosVariaveis` (`comissoes[]`, `cartoes[]`, `inadimplencia` padrão `0.015`, `outros[]`), `regimeTributario` (união discriminada por `tipo: "MEI" | "SIMPLES" | "PRESUMIDO" | "REAL"`, com `anexo` no Simples e `industria: boolean`), `financiamentos` (`principal` com valor, carência, prazo, juros padrão `0.0079`, IOF padrão `0.015`, tarifas; `fin2`, `fin3`, `outros` conforme a planilha), `sazonalidade: { anos: { estagio: (number | "NA")[]; indice: number[]; variacaoCustoFixo: number }[] }` com 5 anos de 12 meses (ano 1 índice padrão `[0.5,0.6,0.7,0.8,0.9,1,0.7,0.8,0.9,1,1.1,1.2]`), `indicadores` (`diasUteis` padrão 25, `tma` padrão `0.1135`, `lucroDesejado` 0, percentuais de cenário padrão `0.1`), `dataInicio`.
  - `planoPadrao(nome: string): BusinessPlan` (tudo válido e zerado com os padrões acima); `export type BusinessPlan = z.infer<typeof businessPlanSchema>`; `export type Financeiro = BusinessPlan["financeiro"]`; `secaoSchemas: Record<SecaoPlano, z.ZodTypeAny>`.

- [ ] **Step 1: Teste que falha** `schema.test.ts`: `businessPlanSchema.parse(planoPadrao("X"))` não lança; `planoPadrao("X").financeiro.sazonalidade.anos.length === 5` e cada ano tem 12 meses; `regimeTributario` `{ tipo: "SIMPLES" }` sem `anexo` falha; valor monetário negativo em `investimentoFixo` falha; `secaoSchemas.fofa.parse({ forcas: [], fraquezas: [], oportunidades: [], ameacas: [] })` passa.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar com base nos dumps de cada aba (campos qualitativos espelham as perguntas da planilha). Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat: modelo de domínio do plano em Zod`.

### Task 6: Motor, investimento, pessoal, faturamento e custos

**Files:**
- Create: `src/engine/investimento.ts`, `src/engine/encargos.ts`, `src/engine/faturamento.ts`, `src/engine/custos.ts`
- Test: `src/engine/__tests__/investimento.test.ts`, `encargos.test.ts`, `faturamento.test.ts`, `custos.test.ts`

**Interfaces:**
- Consumes: tipos de `Financeiro`; `celulas()`; fixtures; dumps de `InvestFixo`, `PrazosEstoques`, `Faturamento`, `MaodeObra`, `CustoFixo`, `OutrosCVs`, `Aliquotas` (só a alíquota de mão de obra de `MaodeObra!E9`).
- Produces:
  - `calcularInvestimento(f: Financeiro): { totalFixo: number; depreciacaoMensal: number; estoqueInicial: number; investimentoTotal: number }` (`InvestFixo!D61`, `InvestFixo!E61`, `PrazosEstoques!C25`, nome `InvestimentoTotal`).
  - `calcularFaturamento(f: Financeiro): { faturamento: number; cmv: number; cds: number; produtos: number; servicos: number }` (nomes `Faturamento`, `CMV`, `CDS`; `Faturamento!F9:F10`).
  - `aliquotaEncargosMaoDeObra(f: Financeiro): number` (`MaodeObra!E9`); `calcularPessoal(f: Financeiro): { folha: number; encargos: number; totalMaoDeObra: number; proLabore: number; proLaboreComInss: number }` (`MaodeObra!G21`, nomes `Folha`, `ProLabore`, `CustoFixo!D10`). A linha de comissões de `MaodeObra!G20` não entra no total, como na planilha.
  - `calcularCustosFixos(f: Financeiro, pessoal, investimento): { itens: { nome: string; valor: number }[]; total: number }` (`CustoFixo!D9:D26`, `D62`).
  - `calcularOutrosCustosVariaveis(f: Financeiro, faturamento: number): { comissoes: number; cartoes: number; inadimplencia: number; outros: number }` (`OutrosCVs!E22`, `E35`, `B38`, `C54`).

- [ ] **Step 1: Testes que falham:** para cada fixture, montar `Financeiro` a partir de `celulas(f)` com um adaptador `financeiroDeCelulas(c)` em `src/engine/__tests__/helpers/financeiro-de-celulas.ts` (cresce a cada task do motor) e verificar com `toBeCloseTo(_, 2)`: `InvestFixo!D61`, `InvestFixo!E61`, `InvestimentoTotal`, `Faturamento`, `CMV`, `CDS`, `MaodeObra!E9`, `MaodeObra!G21`, `CustoFixo!D10`, `CustoFixo!D20`, `CustoFixo!D62`, `OutrosCVs!E22`, `OutrosCVs!E35`, `OutrosCVs!C54`. Mais: com `planoPadrao`, todas as saídas são `0`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar portando as fórmulas dos dumps. Registrar cada uma em `docs/calculos.md` com id `C-INV-nn`, `C-FAT-nn`, `C-PES-nn`, `C-CF-nn`, `C-CV-nn` e origem `Aba!Célula`.
- [ ] **Step 3:** Rodar; esperado PASS. Commit `feat(engine): investimento, faturamento, pessoal e custos`.

### Task 7: Motor, tributos e encargos por regime

**Files:**
- Create: `src/engine/tabelas/aliquotas.ts`, `src/engine/tributos.ts`
- Test: `src/engine/__tests__/tributos.test.ts`

**Interfaces:**
- Consumes: saídas da Task 6; dumps de `Aliquotas`, `TributosSimples`, `TributosEI`, `TributosPres`, `TributosReal`, `ImpostoDetalhado`, `Tributos`.
- Produces:
  - `TABELAS_ALIQUOTAS` (constantes extraídas da aba `Aliquotas` como estão, incluindo `LimiteEI`, `LimiteSimples`, faixas dos anexos, `C204:C211`).
  - `type ColunaTributos = { ir: number; csll: number; cofins: number; pis: number; ipi: number; icms: number; iss: number; totalImpostos: number; percentual: number | null; encargos: { inss; sesi; senai; sebrae; incra; fgts; acidente; salarioEducacao; total: number }; totalGeral: number; vetado: false } | { vetado: true; motivo: string }`.
  - `calcularTributos(f: Financeiro, base: { faturamento; cmv; cds; folha; proLabore }): { mei: ColunaTributos; simples: ColunaTributos; presumido: ColunaTributos; real: ColunaTributos; escolhido: ColunaTributos; dre: { federais: number; icms: number; iss: number; irpj: number; csll: number } }`. `dre` traz os valores que `DRE!E16`, `E17`, `E18`, `E52` e `E53` usam para o regime escolhido.

- [ ] **Step 1: Testes que falham:** por fixture, `Tributos!C19, E19, G19, I19, C31, E31, G31, I31, E33, G33, I33` e `DRE!E16, E17, E18, E52, E53` com `toBeCloseTo(_, 2)`. Para célula da fixture com texto de veto, a coluna correspondente tem `vetado: true` e `motivo` com o texto do Excel. Teste extra: faturamento mensal acima de `LimiteEI / 12` deixa `mei.vetado === true`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar. ICMS do Paraná e limite MEI de R$ 81 mil reproduzidos e anotados em `docs/calculos.md` (`C-TRB-nn`).
- [ ] **Step 3:** Rodar; esperado PASS. Commit `feat(engine): tributos MEI, Simples, Presumido e Real`.

### Task 8: Motor, financiamento

**Files:**
- Create: `src/engine/financiamento.ts`
- Test: `src/engine/__tests__/financiamento.test.ts`

**Interfaces:**
- Consumes: `Financeiro["financiamentos"]`; dump de `Financiamento` e `Plan1!A4:BI8`.
- Produces:
  - `pmt(taxa: number, n: number, vp: number): number` (semântica do Excel com sinal invertido para retornar parcela positiva; `taxa === 0` → `vp / n`; `n <= 0` → `0`).
  - `calcularFinanciamento(f: Financeiro): { iof: number; parcela: number; tabela: { mes: number; juros: number; amortizacao: number; prestacao: number; saldo: number }[]; parcelasMensais: number[] /* 60 meses, Plan1!B8:BI8 */; total: number /* nome Financ.total */; parcelaDre: number /* DRE!E49 */ }`.

- [ ] **Step 1: Testes que falham:** por fixture, `Financiamento!C14`, `C17`, linhas 21 a 80 de `C:F`, `Plan1!B8:BI8`, `DRE!E49`, `Financ.total`. Casos degenerados: `pmt(0, 10, 1000) === 100`; `pmt(0.01, 0, 1000) === 0`; carência 12 e prazo 12 → `parcela === 0` sem `NaN` na tabela.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar (`C-FIN-nn`). Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat(engine): financiamento com carência e parcelas de 60 meses`.

### Task 9: Motor, DRE

**Files:**
- Create: `src/engine/dre.ts`
- Test: `src/engine/__tests__/dre.test.ts`

**Interfaces:**
- Consumes: Tasks 6, 7 e 8.
- Produces: `type LinhaDre = { id: string; rotulo: string; valor: number; percentual: number | null; filhos?: LinhaDre[] }`; `calcularDre(entrada: { faturamento; cmv; cds; prazos: Financeiro["prazosEstoques"]; tributos; outrosCV; custosFixos; parcelaFinanciamento }): { linhas: LinhaDre[]; receita: number; custosVariaveis: number; percentualCustosVariaveis: number | null /* DRE!F14 */; margemContribuicao: number; custosFixos: number; resultadoOperacional: number; investimentos: number; irpjCsll: number; resultadoLiquido: number }`. Ids das linhas raiz: `receita`, `custos-variaveis`, `margem`, `custos-fixos`, `resultado-operacional`, `investimentos`, `irpj-csll`, `resultado-liquido`. A margem segue `DRE!E24 = E10 - E14 + E51`, como na planilha.

- [ ] **Step 1: Testes que falham:** por fixture, `DRE!E10, E11, E12, E14, E15, E19, E20, E21, E22, E24, E26, E46, E48, E51, E55, F14, F24`. Faturamento zero: todos os `percentual` são `null` e nenhum valor é `NaN`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar (`C-DRE-nn`). Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat(engine): DRE`.

### Task 10: Motor, sazonalidade de 5 anos

**Files:**
- Create: `src/engine/sazonalidade.ts`
- Test: `src/engine/__tests__/sazonalidade.test.ts`

**Interfaces:**
- Consumes: resultado da Task 9, `parcelasMensais` da Task 8, `investimentoTotal` da Task 6, `Financeiro["sazonalidade"]`, `dataInicio`.
- Produces: `type MesProjecao = { data: string; receita; custosVariaveis; margem; custosFixos; resultadoOperacional; investimentos; outrosInvestimentos; resultadoLiquido; aporte; acumulado: number; lucratividade: number | null; rentabilidade: number | null }`; `calcularSazonalidade(entrada): { anos: MesProjecao[][] /* 5 × 12 */; acumuladoOperacional: number[]; acumuladoLiquido: number[] /* Plan1!B1:BI2 */; necessidadeCapitalGiroPrimeiroAno: number; lucratividadeAno1: number | null }`. Datas somam 31 dias por mês, como a planilha.

- [ ] **Step 1: Testes que falham:** por fixture, linhas 9 a 21 (ou 22 nos anos 2 a 5) de `Sazonalidade` a `Sazonalidade5`, `Plan1!B1:BI2`, `Sazonalidade!M29`, `Sazonalidade!K31`. Mês com estágio `"NA"` tem receita e custo fixo 0 e `lucratividade === null`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar a partir dos dumps das cinco abas, respeitando o deslocamento de linhas dos anos 2 a 5 (`C-SAZ-nn`). Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat(engine): projeção de 5 anos`.

### Task 11: Motor, indicadores e fachada `calcularPlano`

**Files:**
- Create: `src/engine/indicadores.ts`, `src/engine/index.ts`
- Test: `src/engine/__tests__/indicadores.test.ts`, `src/engine/__tests__/plano.test.ts`

**Interfaces:**
- Consumes: Tasks 6 a 10.
- Produces:
  - `tir(fluxos: number[], chute?: number): number | null` (Newton com bisseção de reserva; `null` quando não converge, equivalente a "Inferior a zero"); `vpl(taxa: number, fluxos: number[]): number` (semântica do `NPV` do Excel: primeiro fluxo descontado um período).
  - `calcularIndicadores(...)`: `{ investimento; capitalGiro; investimentoTotal; financiamento; capitalProprio; pontoEquilibrio: { operacionalMensal; operacionalDiario; financeiroMensal; financeiroDiario; economicoMensal; economicoDiario: number | null }; cicloFinanceiro: number | null; rotacaoEstoque: number | null; lucratividadeMedia: number | null; rentabilidadeMedia: number | null; rentabilidade60Meses: number | null; paybackOperacional: number | "Superior a 60 meses"; paybackFinal: number | "Superior a 60 meses"; grauEndividamento: number | null; tma: number; tir: number | null; vpl: number; realizacao: {...}[]; cenarios: { acrescimoPreco; acrescimoVendas; reducaoCustoMercadoria; reducaoCustoFixo; descontos } }`.
  - `calcularPlano(plano: BusinessPlan): ResultadoPlano` com `ResultadoPlano = { investimento; faturamento; pessoal; custosFixos; outrosCV; tributos; financiamento; dre; sazonalidade; indicadores }`. É a única função que telas e store importam de `@/engine`.

- [ ] **Step 1: Testes que falham:** por fixture, `Indicadores!C9:C14, C20, C21, C24, C25, C29, C30, F40, F41, C41, F47, C51, C52, F51, F52, C55, F56, F57, J20:M28, C63:C68, F63:F68, C72:C77, F72:F77, C81:C86` (texto vira o literal correspondente). `plano.test.ts`: para cada fixture, `calcularPlano(planoDeCelulas(c))` bate `DRE!E55` e `Indicadores!F57`; `calcularPlano(planoPadrao("x"))` percorrido recursivamente não contém `NaN` nem `Infinity`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar (`C-IND-nn`). Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat(engine): indicadores e fachada calcularPlano`.

### Task 12: Persistência, store e autosave

**Files:**
- Create: `src/server/plan-repository.ts`, `src/app/api/plans/route.ts`, `src/app/api/plans/[id]/route.ts`, `src/app/api/plans/[id]/sections/[section]/route.ts`, `src/stores/usePlanStore.ts`, `src/lib/query-client.ts`, `src/features/plano/hooks.ts`, `src/app/(dashboard)/planos/page.tsx`, `src/app/(dashboard)/planos/[id]/layout.tsx`
- Test: `src/server/__tests__/plan-repository.test.ts`, `src/app/api/__tests__/plans.test.ts`, `src/features/plano/__tests__/autosave.test.tsx`

**Interfaces:**
- Consumes: `businessPlanSchema`, `secaoSchemas`, `planoPadrao`, `calcularPlano`, `SaveStatus`.
- Produces:
  - `interface PlanRepository { listar(): Promise<{ id; nome; atualizadoEm }[]>; obter(id): Promise<BusinessPlan | null>; criar(nome): Promise<BusinessPlan>; salvarSecao(id, secao: SecaoPlano, dados: unknown): Promise<BusinessPlan> }`; `criarRepositorioArquivo(dir = "data/plans")` grava um JSON por plano com escrita atômica (arquivo temporário e `rename`).
  - Rotas: `GET/POST /api/plans`; `GET /api/plans/:id` (404 se não existe); `PATCH /api/plans/:id/sections/:section` valida com `secaoSchemas[section]` (400 com `issues` do Zod; 404 para seção desconhecida) e responde o plano atualizado.
  - `usePlanStore`: `{ plano: BusinessPlan | null; resultado: ResultadoPlano | null; dirty: Set<SecaoPlano>; estadoSalvamento: "salvo" | "salvando" | "erro" | "pendente"; salvoEm?: Date; hidratar(p); atualizarSecao(secao, dados); marcarSalvo(secao, em: Date); marcarErro() }`. `resultado` é recalculado com `calcularPlano` a cada `atualizarSecao`.
  - Hooks: `usePlano(id)` (`useQuery(["plan", id])` que hidrata a store); `useAutosave(id)` (debounce de 800 ms por seção suja, `useMutation` PATCH, falha → `marcarErro()` mantendo `dirty`, próxima edição reagenda); `useProgresso(): Record<1|2|3|4|5|6, number>` (fração de telas da etapa com algum campo preenchido).
  - Página `/planos`: lista com "Novo plano" e cards de plano.

- [ ] **Step 1: Testes que falham:** repositório em diretório temporário: criar, obter, salvar seção, listar; `obter("inexistente") === null`. Rotas (chamar os handlers direto com `Request`): PATCH com corpo inválido → 400; seção desconhecida → 404; PATCH válido → 200 e o GET seguinte reflete a mudança. Autosave (fake timers e `fetch` mockado): duas edições em 500 ms geram um único PATCH; PATCH com status 500 deixa `estadoSalvamento === "erro"` e `dirty` com a seção; nova edição dispara novo PATCH que, com sucesso, leva a `"salvo"` e limpa `dirty`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar. Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat: persistência em arquivo, store Zustand e autosave`.

### Task 13: Telas do bloco estratégico

**Files:**
- Create: `src/app/(dashboard)/planos/[id]/{capa,sumario,mercado,fofa,marketing,operacional,parecer}/page.tsx`, formulários em `src/features/{estrategico,mercado}/components/`, `src/components/shared/AvaliacaoConsultor.tsx`, `src/components/shared/ListaDinamica.tsx`
- Test: `src/features/__tests__/estrategico.test.tsx`

**Interfaces:**
- Consumes: `secaoSchemas`, `usePlanStore.atualizarSecao`, `useAutosave`, `WizardNavigation`.
- Produces: padrão de tela reutilizado na Task 14: `useForm({ resolver: zodResolver(secaoSchemas[secao]), defaultValues: plano[secao] })`; `onBlur` do formulário e "Salvar e continuar" chamam `atualizarSecao`; "Salvar e continuar" navega para `proximaTela`. `<AvaliacaoConsultor blocoId: string />` grava `avaliacoes[blocoId]` com "Regular", "Bom" ou "Ótimo" e textos de ajuda da planilha (`Plan1!Q33:Q35`). `<ListaDinamica>` sobre `useFieldArray` com adicionar e remover.

- [ ] **Step 1: Testes que falham:** FOFA mostra 4 cards (Forças, Fraquezas, Oportunidades, Ameaças); adicionar item em Forças e sair do campo chama `atualizarSecao("fofa", ...)` com o item. Mercado: adicionar dois concorrentes e remover o primeiro deixa só o segundo. Sumário: campo obrigatório vazio mostra a mensagem de erro em português e "Salvar e continuar" não navega. `AvaliacaoConsultor` com "Bom" grava `avaliacoes["fofa"] === "Bom"`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar todas as telas listadas, com textos de ajuda adaptados das instruções da planilha, sem travessão. Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat: telas do bloco estratégico`.

### Task 14: Telas de entrada financeira

**Files:**
- Create: `src/app/(dashboard)/planos/[id]/financeiro/{investimentos,faturamento,mao-de-obra,custos,tributos,financiamento,sazonalidade}/page.tsx`, componentes em `src/features/financeiro/components/`, `src/components/shared/EditableTable.tsx`
- Test: `src/features/financeiro/__tests__/telas.test.tsx`

**Interfaces:**
- Consumes: padrão de tela da Task 13; `usePlanStore.resultado`; `CurrencyInput`, `PercentInput`.
- Produces: `<EditableTable colunas linhas={useFieldArray} rodape={subtotais} />` navegável por teclado (setas movem entre células, Enter edita); subtotais vêm de `resultado` (nunca recalculados na tela). Tributos: passo a passo com as 4 colunas de `calcularTributos`, regime vetado com o motivo, e escolha do regime. Sazonalidade: `Tabs` Ano 1 a Ano 5 e botão "Replicar Ano 1 com reajuste de X%" (copia `indice` e `estagio` do ano 1 para os anos 2 a 5 e soma X à `variacaoCustoFixo`).

- [ ] **Step 1: Testes que falham:** Investimentos: adicionar máquina de R$ 10.000,00 atualiza o rodapé "Total investimento fixo" para `R$ 10.000,00`. Mão de obra: 2 funcionários de R$ 2.000,00 mostram o total com encargos igual a `resultado.pessoal.totalMaoDeObra`. Tributos: com faturamento acima do limite do MEI, a coluna MEI mostra o motivo do veto. Sazonalidade: replicar com 5% deixa o ano 3 com o mesmo índice do ano 1 e `variacaoCustoFixo` 0,05 maior. EditableTable: seta para baixo move o foco para a célula de baixo.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar. Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat: telas de entrada financeira`.

### Task 15: DRE e indicadores

**Files:**
- Create: `src/app/(dashboard)/planos/[id]/financeiro/dre-indicadores/page.tsx`, `src/features/financeiro/components/{TabelaDre,KpisPlano,GraficoReceitaLucro,GraficoComposicaoCustos,Cenarios}.tsx`
- Test: `src/features/financeiro/__tests__/dre.test.tsx`

**Interfaces:**
- Consumes: `resultado.dre`, `resultado.indicadores`, `resultado.sazonalidade`; `MetricCard`; componentes de chart do shadcn (Recharts).
- Produces: tela T5.10/T5.12 com 6 KPIs (Investimento total, Faturamento anual, Lucro líquido, Ponto de equilíbrio, Payback, TIR), DRE com linhas expansíveis (`aria-expanded`), valor negativo em `text-negativo`, gráfico de receita e lucro anual nos 5 anos, gráfico de composição de custos e quadro de cenários.

- [ ] **Step 1: Testes que falham:** com um plano de fixture carregado na store, o card "Lucro líquido" mostra `formatarMoeda(resultado.dre.resultadoLiquido * 12)` (o anual), a linha `custos-variaveis` começa recolhida e abre ao clicar, mostrando "Comissões"; resultado negativo recebe a classe `text-negativo`; TIR `null` mostra "Inferior a zero"; payback acima de 60 meses mostra "Superior a 60 meses".
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar. Rodar; esperado PASS.
- [ ] **Step 3:** Commit `feat: DRE, indicadores e gráficos`.

### Task 16: Relatório imprimível e checklist de completude

**Files:**
- Create: `src/app/(dashboard)/planos/[id]/relatorio/page.tsx`, `src/features/plano/completude.ts`, `src/features/plano/components/ChecklistCompletude.tsx`
- Modify: `src/app/(dashboard)/planos/[id]/parecer/page.tsx` (checklist antes do parecer)
- Test: `src/features/plano/__tests__/completude.test.ts`, `src/features/plano/__tests__/relatorio.test.tsx`

**Interfaces:**
- Consumes: `secaoSchemas`, `ETAPAS`, `calcularPlano`, componentes da Task 15.
- Produces: `verificarCompletude(plano: BusinessPlan): { codigo: string; tela: string; pendencias: string[] }[]` (só telas com pendência; pendência = campo obrigatório vazio segundo o schema da seção ou tabela financeira sem nenhuma linha em investimento, faturamento ou custos). Página `/planos/[id]/relatorio` com capa, bloco estratégico, DRE, indicadores, gráficos e parecer; `@media print` esconde menu e ações, fundo claro, quebra de página por etapa; botão "Imprimir ou salvar PDF" chama `window.print()`.

- [ ] **Step 1: Testes que falham:** `verificarCompletude(planoPadrao("x"))` lista T1.02 e T5.01; um plano montado no teste com todas as seções obrigatórias preenchidas e uma linha em investimento, faturamento e custos retorna `[]`. O relatório renderiza os títulos das 6 etapas e o texto do parecer; o botão chama `window.print`.
- [ ] **Step 2:** Rodar; esperado FAIL. Implementar. Rodar; esperado PASS.
- [ ] **Step 3:** `npm run lint`, `npm run typecheck`, `npm run build`; esperado PASS.
- [ ] **Step 4:** Commit `feat: relatório imprimível e checklist de completude`.
