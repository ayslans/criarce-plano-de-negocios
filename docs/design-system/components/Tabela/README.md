Mostra e recebe valores em linhas e colunas, em três usos: leitura, edição e totais. Evolui `src/components/shared/EditableTable.tsx`, `src/components/shared/TabelaTotais.tsx` e as tabelas de leitura das telas financeiras. O inventário das demais peças das telas do plano está no README de Abas.

**O que o app usa hoje nas telas do plano**

| Arquivo | Papel | Desenho novo |
|---|---|---|
| `src/components/shared/EditableTable.tsx` | Tabela de edição com padrão de grade, botão de adicionar e "Nenhum item adicionado.". Abaixo de 1024 px, rola na horizontal com a primeira coluna fixa | Tabela, edição |
| `src/features/financeiro/components/CartaoTabela.tsx` | Cartão da seção com a EditableTable, em Custos, Mão de obra, Faturamento, Investimentos e regime tributário | CartaoSecao com Tabela, edição |
| `src/features/financeiro/components/AnoSazonal.tsx` | EditableTable de linhas fixas, uma por mês, dentro das Abas da Sazonalidade | Tabela, edição sem adicionar e remover |
| `src/components/shared/CampoValor.tsx`, `CurrencyInput.tsx`, `PercentInput.tsx`, `NumberInput.tsx` | Campos de moeda, percentual e número nas células, com a mensagem de erro | Tabela, edição |
| `src/components/shared/TabelaTotais.tsx` | Subtotais do motor, à direita, com "n/d" para razão indefinida | Tabela, totais |
| `src/features/financeiro/components/TabelaDre.tsx` | DRE mensal, com as linhas de detalhe recolhidas | Tabela, leitura |
| `src/features/financeiro/components/TabelaIndicadores.tsx` | "Indicadores de viabilidade" e "Realização do previsto" | Tabela, leitura |
| `src/features/financeiro/components/TabelaGraficoAnual.tsx` | Valores do gráfico anual, só para leitor de tela | Grafico |
| `.tabela-coluna-fixa`, em `src/app/globals.css` | Primeira coluna fixa durante a rolagem horizontal | Sai. A tabela cabe na tela |

**Anatomia**
- Nome da tabela em `aria-label`, com o título da seção. Junto de um gráfico, o nome fica visível, em `caption`.
- Cabeçalho em `texto-suave`, peso 600, com fio `borda` embaixo. O título de coluna de número fica à direita, como os valores.
- Linhas separadas por fio `borda` a 45%, só decorativo. O cabeçalho de linha é `th scope="row"`.
- Números com `tabular-nums`, alinhados à direita e sem quebra de linha. Só a primeira coluna quebra.
- DRE: linha de grupo com fundo `superficie-elevada` e peso 600. O detalhe fica recuado, em `texto-suave`. O botão de abrir ocupa a célula, mede `alvo-toque` e gira a seta.
- Edição: um campo por célula, com contorno `borda`, `raio-campo` e `alvo-toque` de altura. Moeda e percentual alinham à direita. Na última coluna, "Remover", em botão de 44 px.
- Totais: tabela de duas colunas à direita do cartão, rótulo em `texto-suave` e valor em peso 600.

**Estados**
- Negativo: sinal de menos antes do valor, como o app já formata, "-R$ 1.930,00" e "-12,87%". O valor fica em `negativo`. O sinal garante a leitura sem cor.
- Zero: "R$ 0,00" e "0,00%".
- Não calculável: "n/d", como hoje.
- Sem itens: "Nenhum item adicionado." em caixa tracejada, com o botão de adicionar logo abaixo. Os totais continuam à vista, com R$ 0,00.
- Linha nova: entra no fim, com descrição vazia e R$ 0,00. O foco vai para o primeiro campo dela, como hoje.
- Erro na célula: contorno de 2 px em `negativo`, ícone de alerta e a mensagem logo abaixo do campo, em peso 600: "Informe um valor válido dentro do limite permitido.", texto atual do `CampoValor`. O campo tem `aria-invalid` e `aria-describedby` com a mensagem. Espessura, ícone e texto marcam o erro, além da cor.
- Foco: célula ativa com contorno `foco` de 2 px por dentro. O botão de abrir linha usa o anel padrão.
- Limite de linhas: "Adicionar" fica desabilitado, como hoje.
- Documento em avaliação ou aceito: os campos ficam só para leitura, como no componente Campo. Adicionar e remover ficam desabilitados.

**Toque e teclado**
- Leitura: a tabela não recebe foco. Só os botões de abrir linha entram na ordem do Tab. Enter ou Espaço abrem e fecham, e `aria-expanded` diz o estado.
- Edição em tabela, acima do limite dos blocos: padrão de grade do WAI-ARIA, o mesmo de hoje. Uma célula por vez na ordem do Tab. Setas movem entre células, Home e End vão à primeira e à última da linha, Enter ou F2 editam, Enter ou Esc devolvem o foco à célula. Durante a edição, as setas para cima e para baixo seguem a coluna.
- Edição em blocos, até o limite: a grade sai. A tabela usa `role="table"` e `cell`, e cada campo e cada "Remover" entram na ordem natural do Tab, na ordem em que aparecem: nome da linha, campos de cima para baixo e "Remover" no fim do bloco. As setas voltam a mover o cursor dentro do campo. A ordem previsível vale mais que as setas, porque no bloco a coluna vizinha fica embaixo, e não ao lado.
- O limite é de 720 px na tabela larga, com quatro colunas ou mais além de "Remover", de 560 px na de três colunas e de 420 px na de duas. No app, o componente troca a grade pelos blocos observando a largura da própria tabela, com `ResizeObserver`, no mesmo limite da container query.
- No celular, o toque vai direto ao campo.
- "Remover" tem o nome da linha: "Remover Custo 1". Na tabela, mostra só o ícone, em 44 px. No bloco, mostra também o rótulo "Remover", em botão de 44 px de altura, e fica 24 px abaixo do último campo, para não ser tocado por engano. O nome acessível contém o rótulo visível. A aprovar: o rótulo visível "Remover" no bloco.
- "Adicionar" usa o rótulo atual de cada tela, como "Adicionar custo fixo".

**Celular e leitor de tela**
- Nem a página nem a tabela rolam na horizontal.
- A largura que conta é a da tabela, por container query. A mesma regra vale para um cartão estreito no desktop.
- Leitura com até três colunas: continua tabela abaixo de 560 px, com fonte de 13 px, como o app já usa no celular. Cabeçalho e primeira coluna quebram linha, e o detalhe da DRE recua só 12 px. É o caso da DRE e das tabelas dos gráficos.
- A DRE fica em tabela de propósito, mesmo apertada em 360 px. Em blocos, um demonstrativo de 14 linhas ficaria longo demais, e a leitura por coluna é o que dá sentido a ele.
- Leitura com quatro colunas ou mais: cada linha vira um bloco abaixo de 560 px. O bloco traz o nome da linha no alto e, abaixo, cada valor com o nome da coluna à esquerda.
- Edição larga: cada linha vira um bloco até 720 px. Cada campo pede pelo menos 96 px, e as tabelas mais largas do plano, Produtos e Serviços com quatro colunas e a Sazonalidade com seis, sem contar "Remover", não cabem abaixo disso. A marcação leva `jh-tabela--larga`.
- Edição com três colunas, como "Comissões": continua tabela enquanto cabe e vira bloco com 560 px ou menos. A marcação não leva modificador.
- Edição com duas colunas, como "Outros custos fixos": continua tabela acima de 420 px e vira bloco com 420 px ou menos. A marcação leva `jh-tabela--duas`.
- O bloco traz o nome da linha no alto, como "Comissão 1", cada campo com o nome da coluna como rótulo visível e "Remover", com rótulo, no fim.
- O nome de cada campo continua "Valor mensal, Custo 1", como hoje. No bloco, o rótulo visível "Valor mensal" faz parte desse nome.
- Ao virar bloco, o CSS troca o `display` das células, e alguns navegadores deixam de anunciar a tabela. Por isso, a tabela que vira bloco declara os papéis: `table`, `rowgroup`, `row`, `columnheader`, `rowheader` e `cell`. Em tabela larga, a edição usa `grid` e `gridcell`.
- Na leitura em blocos, o nome da coluna repetido no bloco tem `aria-hidden="true"`, porque o leitor de tela já anuncia o cabeçalho.

**O que muda em relação ao app**
- A rolagem horizontal com a primeira coluna fixa dá lugar aos blocos.
- O erro na célula ganha contorno de 2 px, ícone e peso 600.
- A aprovar: rótulo visível "Remover" no bloco. Hoje é só ícone.
- "Nenhum item adicionado." ganha caixa tracejada.
- Na DRE, a porcentagem negativa também fica em `negativo`. Hoje só o valor em reais muda de cor.
- O cabeçalho passa a `texto-suave`, peso 600, em todas as tabelas. Hoje varia de uma para outra.

Os textos da prévia são os do app. O rótulo visível "Remover" no bloco é texto novo em tela, marcado "A aprovar". O nome acessível, "Remover Custo 1", é o atual. A descrição "Licença do software de projeto" é dado fictício.

**Prévia**
- As molduras de 600 e 360 px usam container query, como em TelaPreenchimento: a tabela muda pela própria largura, e não pela da tela.
- Os nomes das tabelas repetidas no tema escuro e nas molduras levam ", tema escuro", ", celular" ou ", 600 px" só para não haver dois nomes iguais na mesma página. No app, o nome é só o título da seção.
- A grade larga mostra o padrão de setas. Na moldura de 600 px, "Outros custos fixos" continua em grade, e Produtos mostra a marcação dos blocos, sem `tabindex` nas células, como a moldura de 360 px.
