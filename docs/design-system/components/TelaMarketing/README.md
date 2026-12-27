Tela de prova da entrega 6: o Plano de marketing do Plano de Negócios montado só com componentes do design system. Evolui `src/features/estrategico/components/FormularioMarketing.tsx`, com os campos de `src/features/estrategico/campos-marketing.ts`, `ValorAoCliente.tsx` e `CanaisDistribuicao.tsx`. Plano da Horta Viva, de Marina Lopes, com dados fictícios.

**O que a tela usa**

| Parte | Componente |
|---|---|
| Menu de etapas, barra, trilha, aviso de salvamento, "Voltar" e "Salvar e continuar" | TelaPreenchimento, navegação entre etapas |
| Título, introdução e etiqueta "Em preenchimento" | TelaPreenchimento |
| Cartão de cada seção, "(i)" e orientação aberta | PainelOrientacao |
| Dica do Ivo no fim de Promoção | Personagem, no tamanho mini |
| Textos, seleções e caixas de "Canais de distribuição" | Campo |
| "Sugerir com IA" | Botao, em contorno |

A tela não tem tabela, gráfico, abas nem indicador, porque o app não os usa aqui.

**Estrutura**
- Seis seções, na ordem do app: Produto, Preço, Promoção, Comunicação, Distribuição e Força de vendas.
- Em Produto, cada aspecto traz o texto e a posição frente à concorrência lado a lado. No celular, um fica embaixo do outro.
- Preço não tem "Sugerir com IA", como hoje.
- A frase do topo usa a variante de toque do app em todos os aparelhos, como define o PainelOrientacao.
- Perguntas, ajudas e orientações são as do app, sem mudança.

**Estados na prévia**
- Tela completa, a partir de 1024 px: Produto e Preço respondidos, Promoção é a primeira seção sem resposta, com a orientação aberta e o Ivo no fim da seção. Aviso "Salvo", "há 2 min".
- Tema escuro: trecho com Preço e Promoção, orientação fechada e aviso "Alterações pendentes".
- Celular, 360 px: trecho com Promoção, orientação aberta, Ivo e ações fixas no rodapé. Aviso "Salvando".

**Toque, teclado e leitor de tela**
- A ordem do Tab segue a leitura: menu, barra, título, cada seção de cima para baixo e as ações.
- Cada caixa de canal tem a linha inteira como alvo, com 44 px de altura. A caixa em si mede 20 px.
- O comportamento do "(i)", do Ivo e do aviso de salvamento é o dos componentes PainelOrientacao, Personagem e TelaPreenchimento.

**Textos**
- Todos os textos de tela são os do app. Nenhum texto novo nesta tela.
- Os textos do aviso de salvamento seguem as marcações "A aprovar" de TelaPreenchimento.
- A faixa da prévia separa os estados e não faz parte da tela.

**Prévia**
- A moldura de 360 px usa container query, como em TelaPreenchimento. A tela não tem altura fixa na moldura, para mostrar o painel inteiro, que cresce sem rolagem própria.
