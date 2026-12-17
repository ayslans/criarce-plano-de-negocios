# Guia de Desenvolvimento: App de Plano de Negócios (Planilha para Web)

Este documento orienta, fase a fase, a transformação da planilha Plano-de-Negocios-2026.xlsx (48 abas) em uma aplicação web moderna, escalável e com excelente experiência de uso. (Texto fornecido pelo usuário em 2026-12-17.)

## 1. Visão Geral da Arquitetura

A planilha original é dividida em dois grandes domínios que devem ditar a arquitetura do app:

- **Bloco Estratégico e Qualitativo (~20 abas):** formulários estruturados, listas dinâmicas e matrizes (Sumário Executivo, Consumidores PF/PJ, Fornecedores, Concorrentes, FOFA, Plano de Marketing, Processo Operacional, Parecer).
- **Bloco Financeiro e Tributário (~25 abas):** motor de cálculo interligado (Investimento Fixo, Mão de Obra, Encargos, Tributos Simples/EI/Presumido/Real, Alíquotas, Financiamento, Sazonalidade 1 a 5 anos, DRE e Indicadores).

### Papel de cada tecnologia na stack

| Tecnologia | Responsabilidade no Projeto |
|---|---|
| Next.js (App Router) | Roteamento, Server Components, API Routes/Route Handlers (se houver BFF) e otimização de performance. |
| TypeScript | Tipagem estrita de todas as entidades, cálculos financeiros e contratos de API. |
| Tailwind CSS | Estilização utilitária, responsividade e tokens de design. |
| shadcn/ui | Biblioteca de componentes acessíveis (Tabs, Dialogs, DataTables, Forms, Cards, Steppers). |
| Phosphor Icons | Iconografia consistente para navegação lateral, indicadores financeiros e ações de tabela. |
| React Hook Form | Controle performático de formulários extensos e arrays dinâmicos (useFieldArray) sem re-renders desnecessários. |
| Zod | Validação de schemas no cliente e no servidor, além de inferência automática de tipos (z.infer). |
| Zustand | Estado global reativo no cliente (rascunho atual do plano, etapa ativa do wizard, simulação em tempo real). |
| TanStack Query | Gerenciamento de estado assíncrono (cache, autosave com debounce, carregamento de planos salvos e mutações). |

## 2. Estrutura de Pastas Sugerida

Arquitetura orientada a funcionalidades (feature-based), isolando o motor financeiro da camada de interface:

```
src/
├── app/(dashboard)/layout.tsx          Sidebar + Header + Barra de progresso
├── app/(dashboard)/planos/page.tsx     Lista de planos de negócios
├── app/(dashboard)/planos/[id]/        sumario, mercado, marketing, operacional, fofa,
│                                       financeiro/{investimentos,mao-de-obra,tributos,sazonalidade,dre-indicadores}, parecer
├── components/ui/                      Componentes base do shadcn/ui
├── components/layout/                  Sidebar, Topbar, WizardNavigation
├── components/shared/                  CurrencyInput, PercentInput, EditableTable
├── features/{mercado,financeiro,estrategico}/   schemas, hooks, componentes
├── engine/                             tributos.ts, encargos.ts, financiamento.ts, sazonalidade.ts, dre.ts, __tests__/
├── stores/usePlanStore.ts              Zustand store
├── lib/query-client.ts, formatters.ts
└── types/business-plan.ts
```

## 3. Fases do Desenvolvimento

**Fase 1, Fundação, Setup e Design System.** Next.js com App Router e TypeScript `strict`; Tailwind e shadcn/ui; instalar @phosphor-icons/react, react-hook-form, @hookform/resolvers, zod, zustand e @tanstack/react-query. Componentes base: CurrencyInput (máscara R$ 0,00), PercentInput (0,00%), MetricCard (ícone Phosphor, valor principal e variação). Shell: Sidebar agrupando as 48 abas em módulos lógicos; indicador de progresso e status de salvamento automático ("Salvo há 2s").

**Fase 2, Modelagem de Domínio e Schemas (Zod).** Agrupar entidades correlatas: ConsumidoresPF + PJ → `mercado.consumidores`; Sazonalidade 1 a 5 → `financeiro.sazonalidade[ano][mes]`; Tributos Simples, EI, Presumido, Real → `financeiro.regimeTributario` (união discriminada). Schemas modulares compostos em `businessPlanSchema`, defaults coerentes para evitar NaN, `export type BusinessPlan = z.infer<typeof businessPlanSchema>`.

**Fase 3, Motor de Cálculo (src/engine/).** 100% de fidelidade matemática à planilha. TypeScript puro + testes. Ordem de dependência: Investimento Fixo → Mão de Obra + Encargos → Financiamento → Alíquotas + Regime → Sazonalidade (5 anos) → DRE → Indicadores (Ponto de Equilíbrio, Lucratividade, Rentabilidade, Payback, VPL, TIR). Golden master: preencher a planilha com 2 ou 3 cenários e garantir os mesmos centavos que o Excel.

**Fase 4, Estado e Persistência.** Zustand com o plano em edição, seletores derivados que chamam o motor em tempo real, flags de UI. TanStack Query: `useQuery(['plan', planId])` hidrata a store; `useMutation` com PATCH `/api/plans/:id/section` em debounce, com feedback por ícones (CloudCheck, CloudArrowUp, WarningCircle).

**Fase 5, Telas do Bloco Estratégico.** useForm + zodResolver; onBlur ou "Salvar e Avançar" atualiza Zustand e dispara a mutação. Listas dinâmicas (useFieldArray), matriz FOFA em grid 2x2, textarea estruturado.

**Fase 6, Telas Financeiras e Dashboards.** Tabelas editáveis com subtotais em tempo real; Sazonalidade com Tabs Ano 1 a 5 e "Replicar Ano 1 com reajuste de X%"; DRE com linhas expansíveis, KPIs (Investimento Total, Faturamento Anual, Lucro Líquido, Ponto de Equilíbrio, Payback, TIR) e gráficos Recharts.

**Fase 7, Exportação e Polimento.** Rota `/planos/[id]/relatorio` para impressão; checklist de completude antes do parecer; revisão de re-renders (useWatch), acessibilidade e responsividade.

## 4. Priorização do MVP

1. Setup da stack + layout base + navegação por módulos.
2. Schemas Zod + motor financeiro validado contra o Excel.
3. Telas de input financeiro.
4. DRE + Indicadores com gráficos.
5. Telas do bloco estratégico.
6. Autosave + exportação em PDF.
