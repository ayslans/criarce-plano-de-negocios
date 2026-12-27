# Fase 4: Estado, persistência e contas

## Objetivo

Manter o plano em edição, salvá-lo automaticamente e garantir que cada pessoa acesse somente os seus.

## Escopo

- Plano em edição no Zustand, com resultado em tempo real, e gravação automática por seção.
- PostgreSQL com planos cifrados, histórico por sessão e isolamento por conta com RLS.
- Gravação idempotente: um reenvio não duplica o efeito.
- Login com Google, com e-mail e senha ou com código por e-mail.
- Próximas entregas: retenção das versões, troca da chave mestra, papéis de acesso e envio ao consultor.

## Pronto quando

- Os itens abertos saem das limitações conhecidas do README.
- O servidor aplica os papéis em todas as rotas de planos, com testes de acesso permitido e negado.
- A troca da chave mestra foi ensaiada, inclusive com interrupção no meio.

## Fora do escopo

Reescrita do backend, tratada na fase 8.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/4)
- **Issues:** [#38](https://github.com/ayslans/criarce-plano-de-negocios/issues/38), [#46](https://github.com/ayslans/criarce-plano-de-negocios/issues/46), [#47](https://github.com/ayslans/criarce-plano-de-negocios/issues/47), [#48](https://github.com/ayslans/criarce-plano-de-negocios/issues/48), [#49](https://github.com/ayslans/criarce-plano-de-negocios/issues/49), [#50](https://github.com/ayslans/criarce-plano-de-negocios/issues/50), [#51](https://github.com/ayslans/criarce-plano-de-negocios/issues/51)
- **Pull requests:** [#14](https://github.com/ayslans/criarce-plano-de-negocios/pull/14), [#15](https://github.com/ayslans/criarce-plano-de-negocios/pull/15), [#16](https://github.com/ayslans/criarce-plano-de-negocios/pull/16), [#30](https://github.com/ayslans/criarce-plano-de-negocios/pull/30), [#31](https://github.com/ayslans/criarce-plano-de-negocios/pull/31), [#33](https://github.com/ayslans/criarce-plano-de-negocios/pull/33), [#34](https://github.com/ayslans/criarce-plano-de-negocios/pull/34), [#57](https://github.com/ayslans/criarce-plano-de-negocios/pull/57), [#58](https://github.com/ayslans/criarce-plano-de-negocios/pull/58), [#83](https://github.com/ayslans/criarce-plano-de-negocios/pull/83), [#87](https://github.com/ayslans/criarce-plano-de-negocios/pull/87), [#91](https://github.com/ayslans/criarce-plano-de-negocios/pull/91)

## Referências

- [Login com Google](../superpowers/specs/2026-12-21-oauth-google-postgresql.md)
- [Histórico por sessão](../superpowers/specs/2026-12-22-historico-por-sessao.md)
- [Política de idempotência](../superpowers/specs/2026-12-22-politica-idempotencia-criarce.md)
- [Guia de operação](../operacao.md)
