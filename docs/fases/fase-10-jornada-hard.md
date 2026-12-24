# Fase 10: Jornada Hard, boas-vindas, trilha e mapa

## Objetivo

Receber a startup com o Ivo Criativo, registrar o perfil e a trilha e mostrar as 11 fases até o DemoDay, com o Plano de Negócios como parte da jornada.

## Escopo

- Paleta e marca da Jornada Hard no app inteiro, com a barra superior grafite.
- Página viva do design system, em `/design-system`.
- Perfil e trilha de cada conta na API, cifrados e isolados por conta.
- Boas-vindas, escolha da trilha e mapa das fases, no app com servidor e no protótipo.
- "Meus documentos", com o Plano de Negócios, e a entrada que leva à jornada.

## Pronto quando

- Uma conta nova entra, preenche as boas-vindas, escolhe a trilha e chega ao mapa.
- Sair e entrar de novo leva direto ao mapa, com os dados salvos.
- Uma conta existente chega aos seus planos sem preencher o perfil.
- Uma conta nunca lê a jornada de outra.
- Sessão encerrada ou falha de rede preserva o que foi digitado.
- O fluxo funciona no protótipo, por teclado, nos dois temas e em 360 px.
- As telas e os cálculos do plano permanecem iguais, exceto a marca, a barra superior, a paleta e a cor da receita no gráfico anual.

## Validação

Feita em 24/12/2026, no Edge, com contas e dados fictícios. O app com servidor rodou em uma stack de teste separada, e o protótipo, a partir do build local.

**Verificado**

- Os sete critérios acima.
- `scripts/smoke-stack.sh`, agora com gravação e leitura da jornada e conferência de que o banco não guarda o texto claro.
- Troca de conta em outra aba, com duas contas fictícias: a tela avisa, preserva o texto e nada é gravado na conta nova.
- As correções abaixo, no app com servidor. As duas de estilo foram conferidas também no build do protótipo.
- Logs do Nginx, da API, do Next.js e do banco sem nenhum dado do perfil.
- Protótipo com Marina Lopes, Caio Torres e Helena Prado, inclusive "Recomeçar", sem pedidos a `/api` ou `/auth`.
- Boas-vindas, trilha, mapa e Meus documentos por teclado, com foco visível, movimento reduzido, nos dois temas e em 360, 768, 1024 e 1440 px.
- Ivo ausente na área da mentora, nas mensagens de erro e no PDF.
- Textos das telas do plano e relatório em PDF do Caio iguais aos da versão publicada antes da fase.

**Corrigido na validação**

- O relatório salvo em PDF com o tema escuro ativo saía com as margens pretas. Agora sai claro nos dois temas.
- A contagem de startups, na entrada, tinha contraste abaixo de 4,5:1. Agora tem o mesmo do título.
- Com o formulário aberto por uma conta, a entrada de outra em nova aba levava o perfil para a conta errada. Agora a página só aceita a conta com que abriu.

**Não verificado**

- Leitura com um leitor de tela real. A conferência usou a árvore de acessibilidade e o axe.
- Login com Google e envio de código por e-mail, que dependem de serviços externos.
- Outros navegadores e aparelhos físicos.
- Etapa da base de IA no smoke, que depende de configuração própria.
- Protótipo já publicado no GitHub Pages, que só recebe estas mudanças depois do merge.

**Em aberto**

- O texto de finalidade dos dados, nas boas-vindas, aguarda a validação do CriarCE ([#111](https://github.com/ayslans/criarce-plano-de-negocios/issues/111)), antes de o app ser aberto ao público.

## Fora do escopo

Equipes, acesso do mentor, envio e parecer, novos documentos, perguntas por trilha e passagem das telas do plano para o novo desenho.

## Acompanhamento

- **Situação atual:** [milestone da fase](https://github.com/ayslans/criarce-plano-de-negocios/milestone/10)
- **Issues:** [#106](https://github.com/ayslans/criarce-plano-de-negocios/issues/106), [#107](https://github.com/ayslans/criarce-plano-de-negocios/issues/107), [#108](https://github.com/ayslans/criarce-plano-de-negocios/issues/108), [#109](https://github.com/ayslans/criarce-plano-de-negocios/issues/109), [#110](https://github.com/ayslans/criarce-plano-de-negocios/issues/110), [#111](https://github.com/ayslans/criarce-plano-de-negocios/issues/111), [#112](https://github.com/ayslans/criarce-plano-de-negocios/issues/112), [#113](https://github.com/ayslans/criarce-plano-de-negocios/issues/113), [#114](https://github.com/ayslans/criarce-plano-de-negocios/issues/114), [#115](https://github.com/ayslans/criarce-plano-de-negocios/issues/115), [#116](https://github.com/ayslans/criarce-plano-de-negocios/issues/116), [#117](https://github.com/ayslans/criarce-plano-de-negocios/issues/117)

## Referências

- [Especificação detalhada](../superpowers/specs/2026-12-24-jornada-hard-design.md)
- [Plano](../superpowers/plans/2026-12-24-jornada-hard-entrega-1.md)
- [Design system](../design-system/README.md)
