# Fase 9: Preenchimento assistido por IA

## Objetivo

Propor textos para cada seção do plano a partir do próprio negócio e dos materiais do CriarCE, sempre com revisão e aceite da pessoa.

## Escopo

- Serviço de sugestões na API, com busca na base de conhecimento.
- Base em banco separado dos planos e ingestão com Airflow e MinIO.
- Catálogo das 16 seções atendidas e dos dados que podem ser enviados.
- Rotas com consentimento e limite de 20 pedidos por hora em cada conta.
- Revisão, edição e aplicação das sugestões na tela.

## Pronto quando

- Nada é gravado sem o aceite.
- Dados dos empreendedores e valores financeiros nunca são enviados.
- Sem configuração de IA, o app funciona normalmente.
- O fluxo completo foi validado com uma chave real da OpenAI, com autorização.

## Fora do escopo

Conversa guiada, envio de documentos pelo empreendedor, curadoria por IA e modelos locais.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/9)
- **Issues:** [#59](https://github.com/ayslans/criarce-plano-de-negocios/issues/59), [#60](https://github.com/ayslans/criarce-plano-de-negocios/issues/60), [#61](https://github.com/ayslans/criarce-plano-de-negocios/issues/61), [#62](https://github.com/ayslans/criarce-plano-de-negocios/issues/62), [#63](https://github.com/ayslans/criarce-plano-de-negocios/issues/63), [#64](https://github.com/ayslans/criarce-plano-de-negocios/issues/64), [#65](https://github.com/ayslans/criarce-plano-de-negocios/issues/65)
- **Pull requests:** [#93](https://github.com/ayslans/criarce-plano-de-negocios/pull/93), [#94](https://github.com/ayslans/criarce-plano-de-negocios/pull/94), [#96](https://github.com/ayslans/criarce-plano-de-negocios/pull/96)

## Referências

- [Especificação detalhada](../superpowers/specs/2026-12-22-preenchimento-assistido-ia.md)
- [Plano](../superpowers/plans/2026-12-22-preenchimento-assistido-ia.md)
