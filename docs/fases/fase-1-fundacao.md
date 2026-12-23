# Fase 1: Fundação, setup e design system

## Objetivo

Preparar o projeto, a identidade visual, a navegação e a esteira de entrega sobre as quais as demais fases se apoiam.

## Escopo

- Next.js com App Router e TypeScript `strict`, com tokens do CriarCE nos temas claro e escuro.
- Componentes de base: moeda, percentual, cartões de indicador e menu lateral com o progresso de cada etapa.
- Tela de entrada no estilo do portfólio, com as startups em fluxo contínuo.
- CI com testes, lint, tipos e build, Dependabot e demonstração estática no GitHub Pages.
- Stack em containers: Nginx, réplicas do app, PostgreSQL com pgvector e pgAdmin.
- README, guia de operação e guia de contribuição.

## Pronto quando

- O CI reprova código com falha de teste, lint, tipos ou build.
- `docker compose up -d --build --wait` sobe a stack, e `scripts/smoke-stack.sh` a confere.
- As cores passam no contraste WCAG AA, verificado em teste.

## Fora do escopo

Regras de negócio, cálculo e gravação de planos.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/1)
- **Issues:** [#35](https://github.com/ayslans/criarce-plano-de-negocios/issues/35)
- **Pull requests:** [#1](https://github.com/ayslans/criarce-plano-de-negocios/pull/1), [#2](https://github.com/ayslans/criarce-plano-de-negocios/pull/2), [#3](https://github.com/ayslans/criarce-plano-de-negocios/pull/3), [#4](https://github.com/ayslans/criarce-plano-de-negocios/pull/4), [#5](https://github.com/ayslans/criarce-plano-de-negocios/pull/5), [#12](https://github.com/ayslans/criarce-plano-de-negocios/pull/12), [#17](https://github.com/ayslans/criarce-plano-de-negocios/pull/17), [#18](https://github.com/ayslans/criarce-plano-de-negocios/pull/18), [#22](https://github.com/ayslans/criarce-plano-de-negocios/pull/22), [#23](https://github.com/ayslans/criarce-plano-de-negocios/pull/23), [#76](https://github.com/ayslans/criarce-plano-de-negocios/pull/76), [#92](https://github.com/ayslans/criarce-plano-de-negocios/pull/92)

## Referências

- [Guia de desenvolvimento](../guia-desenvolvimento.md)
- [Visual do portfólio](../superpowers/specs/2026-12-18-visual-portfolio-responsivo-design.md)
- [Plano dos containers](../superpowers/plans/2026-12-18-containers.md)
- [Tokens](../tokens.json)
