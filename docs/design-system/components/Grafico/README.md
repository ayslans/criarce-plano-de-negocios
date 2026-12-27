Mostra a evolução e a composição dos números do plano, sempre acompanhado dos valores em texto. Evolui `src/features/financeiro/components/GraficoReceitaLucro.tsx` e `GraficoComposicaoCustos.tsx`, na tela DRE e indicadores. Parte da correção da #109: receita em `serie-receita`, lucro em `positivo` e prejuízo em `negativo`, com legenda em texto.

**O que o app usa hoje**

| Arquivo | Papel | Desenho novo |
|---|---|---|
| `GraficoReceitaLucro.tsx` | Barras anuais do Recharts, legenda com "Receita" e "Lucro líquido", dica ao passar o mouse e prejuízo em vermelho | Grafico, receita e lucro |
| `TabelaGraficoAnual.tsx` | Valores do gráfico anual, só para leitor de tela | Tabela equivalente, à vista |
| `GraficoComposicaoCustos.tsx` | Barras horizontais de uma série em `info`, nomes em 150 px fixos e tabela só para leitor de tela | Grafico, composição dos custos |

**Anatomia**
- Topo da seção como no PainelOrientacao: título, "(i)" com "Como ler" e a descrição atual.
- Legenda acima do desenho, com amostra de 16 px e o nome da série.
- Receita e lucro: eixo de valores à esquerda, em `texto-suave` 12 px, no formato compacto do app ("250 mil"). Grade em `borda` a 45%, linha do zero em `borda` cheia e os anos embaixo.
- Composição: uma linha por categoria, com o nome, a barra e a participação no fim. A barra mais longa é o maior gasto, e a escala parte do maior valor.
- Tabela equivalente logo abaixo, à vista, no formato do componente Tabela, com o nome em `caption`.

**Séries**

| Série | Cor | Forma |
|---|---|---|
| Receita | `serie-receita` | Barra cheia |
| Lucro líquido | `positivo` | Barra com contorno e hachura a 45° |
| Prejuízo | `negativo` | Barra com contorno e hachura no sentido oposto, abaixo da linha do zero |
| Custos por categoria | `link` | Barra cheia, série única |

- Receita e lucro ficam lado a lado em cada ano, com 2 px entre as barras.
- Entre si, receita e lucro têm 2,9:1 no tema claro e 2,4:1 no escuro. A hachura distingue as duas sem depender da cor, e a legenda repete a mesma amostra.
- O prejuízo fica abaixo do zero. A posição já diz que o valor é negativo, e a tabela mostra o sinal de menos.
- Toda barra tem contorno com pelo menos 3:1 sobre `superficie`, nos dois temas.
- No app, o Recharts continua. A hachura vem de um `<pattern>` SVG pintado com o token, e a mesma amostra vai para a legenda.
- O relatório em PDF fica fora desta mudança e mantém as cores atuais.

**Estados**
- Com prejuízo em algum ano: a escala desce até o menor valor, a linha do zero sobe, e a legenda traz "Prejuízo". Com prejuízo em todos os anos, as barras de resultado ficam todas abaixo do zero, e a legenda mostra só "Receita" e "Prejuízo".
- Sem prejuízo: a escala começa no zero, e a legenda mostra só "Receita" e "Lucro líquido", como hoje.
- Valores zerados, como num plano recém-aberto: os anos e a linha do zero continuam à vista, sem barras, e a tabela mostra R$ 0,00.
- Composição com total de R$ 0,00: sem barras, e a participação aparece como "n/d" no fim da linha e na tabela, como o app já faz.
- Dica: abre à direita da coluna do ano. Nos Anos 4 e 5, abre à esquerda, para não sair do cartão, como o Recharts já faz.

**Valores em texto**
- Todo gráfico vem com a tabela equivalente à vista, com os mesmos valores. Hoje ela existe só para leitor de tela.
- Receita e lucro: Ano, Receita e Lucro líquido, com o lucro negativo em `negativo` e sinal de menos.
- Composição: Categoria, Valor mensal e Participação.
- Desenho e legenda têm `aria-hidden="true"`. O leitor de tela lê a tabela, que nomeia as séries nos cabeçalhos.
- A dica ao passar o mouse continua, com o ano e o valor de cada série em reais. Ela repete a tabela e nunca é o único caminho para um valor.

**Toque e teclado**
- O gráfico não recebe foco e não tem ação. O toque e o teclado não abrem a dica, porque a tabela já está à vista.

**Celular**
- O desenho ocupa a largura do cartão, sem rolagem. Em 360 px, cada ano tem cerca de 46 px para as duas barras, e os nomes dos anos ficam inteiros.
- A legenda quebra linha.
- Na composição, o nome da categoria sobe para cima da barra abaixo de 560 px.
- A tabela equivalente mantém as três colunas, nas regras do componente Tabela.

**A aprovar**
- A aprovar: a entrada "Prejuízo" na legenda, quando algum ano tem prejuízo. O app tem só "Receita" e "Lucro líquido", e a descrição avisa que o lucro negativo aparece em vermelho.
- A aprovar: as tabelas à vista, com os nomes "Receita e lucro líquido por ano" e "Composição dos custos mensais", que hoje só o leitor de tela anuncia.
- A aprovar: a participação em percentual no fim de cada barra da composição.
- A aprovar: trocar a descrição "Lucro negativo aparece em vermelho." por "Lucro negativo aparece como prejuízo, abaixo da linha do zero.", porque a cor deixa de ser o único sinal. A prévia mantém o texto atual até a aprovação.
