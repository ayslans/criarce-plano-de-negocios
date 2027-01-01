Mostra a orientação "(i)" de uma seção dentro da própria seção. Evolui `src/components/shared/BotaoOrientacao.tsx` e o cabeçalho de `src/components/shared/CartaoSecao.tsx`. A dica do Ivo continua em `src/components/shared/DicaDoIvo.tsx`, com o Personagem. O inventário completo do que as telas do plano usam hoje está no README de Abas.

**O que muda em relação ao app**
- Hoje o painel flutua sobre a tela, abre ao passar o mouse e calcula se cabe acima ou abaixo do botão. Pode cobrir o Ivo, os campos e as barras fixas.
- No desenho novo, o painel abre no fluxo da seção, logo abaixo do título, e empurra os campos para baixo. Nada fica por cima de nada.
- Abre e fecha só por toque, clique ou teclado. Passar o mouse não abre, para o conteúdo não se mover sozinho.

**Anatomia**
- Topo da seção: título, botão "(i)" logo após o título e, à direita, a ação da seção, como "Sugerir com IA".
- Painel: título só com o nome da seção, como no app, botão "Fechar", a finalidade e a lista de campos com como preencher e o exemplo, quando houver.
- O Ivo, quando a seção tem a dica, fica no fim da seção, depois dos campos. Painel e Ivo ocupam lugares fixos e diferentes da mesma seção.

**Estados**
- Fechado: o "(i)" aparece em `texto-suave`, sem contorno, com `aria-expanded="false"`. O painel sai da página e o botão fica sem `aria-controls`.
- Aberto: o "(i)" ganha contorno `borda` e fundo `superficie-elevada`, com `aria-expanded="true"` e `aria-controls` apontando para o painel, que fica à vista.
- Foco: contorno `foco` no "(i)" e no "Fechar".
- Telas só de leitura, como DRE e indicadores, usam "Como ler" e não têm dica do Ivo.

**Toque e teclado**
- O "(i)" e o "Fechar" medem `alvo-toque`. O ícone tem 22 px, e a área de toque é o círculo inteiro.
- Enter ou Espaço no "(i)" abre o painel, e o foco continua no botão. Tab segue a ordem de leitura: a ação da seção, como "Sugerir com IA", o "Fechar" do painel e os campos.
- Enter ou Espaço de novo, "Fechar" ou Esc fecham o painel. O foco volta para o "(i)".
- Vários painéis podem ficar abertos ao mesmo tempo, um por seção.
- Com movimento reduzido, o painel aparece sem transição.

**Leitor de tela e celular**
- O "(i)" tem o nome "Como preencher: Promoção" e fica fora do título, para o título da seção continuar o mesmo.
- O painel é uma região com `aria-labelledby` no próprio título. A lista usa `dl`, com o campo em `dt` e a orientação e o exemplo em `dd`.
- O texto do exemplo começa com "Exemplo:".
- No celular, o painel ocupa a largura da seção, sem rolagem própria, e o Ivo segue no tamanho mini.
- A frase do topo da tela, de `DicaOrientacao`, perde a variante "Passe o mouse". Vale em todos os aparelhos a variante de toque que o app já tem: "Toque nos ícones (i) ao lado de cada seção para ver orientações e exemplos de preenchimento."
- Com uma lista longa, como os sete campos de Promoção, o painel cresce no fluxo e empurra os campos para baixo, sem rolagem própria. "Fechar" fica no topo, ao lado do título do painel, e o "(i)" continua acima dele.
- Na impressão, o "(i)" e o painel não aparecem.
