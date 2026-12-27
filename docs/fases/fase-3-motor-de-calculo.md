# Fase 3: Motor de cálculo

## Objetivo

Reproduzir os cálculos da planilha em TypeScript puro e registrar cada exceção decidida em favor da legislação.

## Escopo

- Investimento, mão de obra, encargos, custos, tributos, financiamento, sazonalidade, DRE e indicadores em `src/engine/`.
- Comparação com o Excel em três cenários: Simples em serviços, Presumido na indústria e MEI no comércio.
- Anexo V pela regra vigente, tributos por ano-calendário e Fator R com contribuição patronal, 13º e férias.
- Decisões em aberto sobre o Simples: tabelas dos Anexos I a IV e refinamentos do Fator R.

## Pronto quando

- Cada célula comparada coincide com o Excel em duas casas decimais, salvo as exceções registradas.
- Toda regra está em `docs/calculos.md`, com id e origem.
- As decisões das issues abertas estão registradas com data e cobertas por testes.

## Fora do escopo

Telas e gravação. O motor roda no navegador e não acessa a API.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/3)
- **Issues:** [#37](https://github.com/ayslans/criarce-plano-de-negocios/issues/37), [#42](https://github.com/ayslans/criarce-plano-de-negocios/issues/42), [#43](https://github.com/ayslans/criarce-plano-de-negocios/issues/43), [#44](https://github.com/ayslans/criarce-plano-de-negocios/issues/44), [#45](https://github.com/ayslans/criarce-plano-de-negocios/issues/45), [#78](https://github.com/ayslans/criarce-plano-de-negocios/issues/78), [#79](https://github.com/ayslans/criarce-plano-de-negocios/issues/79), [#80](https://github.com/ayslans/criarce-plano-de-negocios/issues/80), [#81](https://github.com/ayslans/criarce-plano-de-negocios/issues/81)
- **Pull requests:** [#20](https://github.com/ayslans/criarce-plano-de-negocios/pull/20), [#82](https://github.com/ayslans/criarce-plano-de-negocios/pull/82)

## Referências

- [Regras de cálculo](../calculos.md)
- [Guia de desenvolvimento](../guia-desenvolvimento.md)
