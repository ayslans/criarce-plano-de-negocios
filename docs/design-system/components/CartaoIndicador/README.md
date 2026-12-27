Mostra um número-chave do plano em destaque. Evolui `src/components/shared/MetricCard.tsx`, usado em `src/features/financeiro/components/KpisPlano.tsx` na tela DRE e indicadores.

**O que o app usa hoje**

| Arquivo | Papel | Desenho novo |
|---|---|---|
| `src/components/shared/MetricCard.tsx` | Título com ícone, valor de 24 px, tom neutro, positivo ou negativo, variação opcional com "n/d". Sobe 4 px ao passar o mouse | CartaoIndicador |
| `src/features/financeiro/components/KpisPlano.tsx` | Seis cartões em grade de uma, duas e três colunas, e a nota sobre os valores anuais | Grade de CartaoIndicador |

**Anatomia**
- Cartão com `superficie`, contorno `borda` e `raio-card`, sem sombra.
- Título com ícone de 20 px em `link` e texto de 14 px em `texto-suave`.
- Valor de 24 px, peso 700, com `tabular-nums`. Pode ser número ou um texto do motor, como "Superior a 60 meses" e "Inferior a zero".
- Variação, quando houver, numa linha abaixo do valor: seta, número com sinal e o termo de comparação.
- Grade em `ul`, dentro de uma seção com nome, como "Indicadores principais". Colunas de pelo menos 240 px: três por linha no desktop, duas no tablet e uma no celular.

**Estados**
- Valor: em `texto`.
- Variação: seta para cima ou para baixo e o sinal, "+20,69%" ou "-4,10%". Fica em `texto-suave`, sem cor de bom ou ruim, porque a alta de um custo e a alta da receita pedem leituras opostas. Seta e sinal dizem a direção.
- Resultado negativo: valor em `negativo` com o sinal de menos, "-R$ 42.000,00". Vale para o lucro, como hoje.
- Não disponível: "n/d" em `texto-suave`. Hoje aparece no ponto de equilíbrio quando o motor não consegue calcular.

**Toque, teclado e leitor de tela**
- O cartão não é interativo. Não recebe foco, e passar o mouse não muda nada. Hoje ele sobe 4 px, o que sugere um clique que não existe.
- O leitor de tela lê título e valor em sequência: "Lucro líquido, -R$ 42.000,00". O ícone e a seta têm `aria-hidden`. Cada cartão é um item da lista.
- "n/d" fica visível com `aria-hidden`, e o leitor de tela ouve "não disponível".

**Celular**
- Um cartão por linha, com o valor em 20 px. Texto longo quebra linha, sem nada cortado.
- Em 360 px, "R$ 19.544,74 por mês" cabe em uma linha.

**A aprovar**
- A aprovar: o termo de comparação na variação, como "em relação ao Ano 3". Hoje nenhuma tela do plano mostra variação, e o MetricCard exibe só o percentual.
- A aprovar: "não disponível" como leitura de "n/d" para o leitor de tela.
- A aprovar: a seta para baixo e o formato "-4,10%" da variação negativa, que nenhuma tela usa hoje.
- A aprovar: os títulos "Faturamento do Ano 4" e "Ponto de equilíbrio do Ano 2", que só existem na prévia para dar sentido à variação. Os títulos do app ficam como estão.

A nota sob a grade, "Faturamento e lucro anuais são o valor mensal do DRE multiplicado por 12...", é texto atual do `KpisPlano`.

