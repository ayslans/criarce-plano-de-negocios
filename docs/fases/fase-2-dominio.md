# Fase 2: Modelagem do domínio e schemas

## Objetivo

Reunir as 48 abas da planilha em um modelo único, validado e tipado.

## Escopo

- Schemas Zod por área (estratégico, mercado e financeiro), compostos em `businessPlanSchema`.
- Regime tributário como união discriminada: MEI, Simples, Presumido e Real.
- Sazonalidade por ano e mês.
- Tipo `BusinessPlan` derivado do schema, sem definição paralela.

## Pronto quando

- Um plano novo é válido e não produz `NaN`.
- As opções de atividade seguem a lista da planilha.

## Fora do escopo

Cálculo, telas e persistência.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/2)
- **Issues:** [#36](https://github.com/ayslans/criarce-plano-de-negocios/issues/36)
- **Pull requests:** entregue antes do uso de pull requests, direto na `main`

## Referências

- [Design do app](../superpowers/specs/2026-12-14-criarce-plano-de-negocios-design.md)
- [Plano do MVP](../superpowers/plans/2026-12-17-criarce-app-mvp.md)
