# Fase 8: Backend em FastAPI

## Objetivo

Concentrar todo o backend em uma API FastAPI, com autenticação Bearer, sem mudança para quem usa o app.

## Escopo

- Login, planos, idempotência e comandos de operação em Python.
- Bearer de 10 minutos em memória, com a sessão em cookie `HttpOnly`.
- Mesmo banco, mesma cifra e mesmos endereços.
- Troca em três etapas: API em paralelo, troca do tráfego e remoção do backend em TypeScript.

## Pronto quando

- Zod e Pydantic aceitam e recusam os mesmos planos, conferido no CI.
- O Next.js não recebe segredos nem acessa o banco.
- A troca e a volta foram ensaiadas e estão documentadas.

## Fora do escopo

Papéis de acesso e envio ao consultor (fase 4) e mudança de telas.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/8)
- **Issues:** [#66](https://github.com/ayslans/criarce-plano-de-negocios/issues/66), [#67](https://github.com/ayslans/criarce-plano-de-negocios/issues/67), [#68](https://github.com/ayslans/criarce-plano-de-negocios/issues/68), [#69](https://github.com/ayslans/criarce-plano-de-negocios/issues/69), [#70](https://github.com/ayslans/criarce-plano-de-negocios/issues/70), [#71](https://github.com/ayslans/criarce-plano-de-negocios/issues/71), [#72](https://github.com/ayslans/criarce-plano-de-negocios/issues/72), [#73](https://github.com/ayslans/criarce-plano-de-negocios/issues/73), [#74](https://github.com/ayslans/criarce-plano-de-negocios/issues/74), [#75](https://github.com/ayslans/criarce-plano-de-negocios/issues/75)
- **Pull requests:** [#77](https://github.com/ayslans/criarce-plano-de-negocios/pull/77), [#86](https://github.com/ayslans/criarce-plano-de-negocios/pull/86), [#88](https://github.com/ayslans/criarce-plano-de-negocios/pull/88), [#89](https://github.com/ayslans/criarce-plano-de-negocios/pull/89), [#90](https://github.com/ayslans/criarce-plano-de-negocios/pull/90)

## Referências

- [Especificação detalhada](../superpowers/specs/2026-12-22-backend-fastapi.md)
- [Plano](../superpowers/plans/2026-12-22-backend-fastapi.md)
- [Roteiro de troca](../troca-backend.md)
