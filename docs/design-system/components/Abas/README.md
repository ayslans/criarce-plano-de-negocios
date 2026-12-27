Alterna entre partes de um mesmo conteúdo, uma de cada vez. Evolui `src/components/ui/tabs.tsx`, que hoje separa os cinco anos da projeção em Sazonalidade.

**O que o app usa hoje nas telas do plano**

| Arquivo | Papel | Desenho novo |
|---|---|---|
| `src/components/ui/tabs.tsx` | Abas dos anos em `FormularioSazonalidade.tsx`, o único uso | Abas |
| `src/components/shared/BotaoOrientacao.tsx` | Botão "(i)" com painel flutuante, aberto ao passar o mouse ou tocar, e a dica "Passe o mouse sobre os ícones (i)" | PainelOrientacao |
| `src/components/shared/CartaoSecao.tsx` | Cartão da seção, com título, "(i)", ação e a dica do Ivo no fim | PainelOrientacao |
| `src/components/shared/DicaDoIvo.tsx` | Ivo mini com a finalidade da orientação | Personagem, dentro do PainelOrientacao |
| `src/components/layout/Sidebar.tsx` | Menu lateral das etapas, a partir de 1024 px, com barras de progresso | TelaPreenchimento |
| `src/components/layout/MenuMovel.tsx` | Gaveta com as etapas abaixo de 1024 px | TelaPreenchimento |
| `src/components/layout/WizardNavigation.tsx` | "Voltar" e "Salvar e continuar", fixos no rodapé abaixo de 1024 px | TelaPreenchimento |
| `src/components/shared/SaveStatus.tsx` | Aviso de salvamento, com cinco situações | TelaPreenchimento |

Tabelas, gráficos e indicadores ficam nos componentes Tabela, Grafico e CartaoIndicador.

**Anatomia**
- Lista com `role="tablist"` e nome próprio, como "Anos da projeção".
- Cada aba é um botão com `role="tab"`, texto curto e números com `tabular-nums`.
- O conteúdo da aba vem logo abaixo, em `role="tabpanel"`, ligado à aba por `aria-labelledby`.

**Estados**
- Aba atual: fundo cheio em `acao` e texto em `acao-texto`. A forma preenchida distingue a aba, além da cor.
- Demais abas: sem fundo, texto `texto-suave`. Ao passar o mouse, ganham contorno `borda` e texto `texto`.
- Foco: contorno `foco` de 2 px, afastado 2 px, visível na aba atual e nas demais.

**Toque e teclado**
- Cada aba mede pelo menos `alvo-toque`. Um toque troca o conteúdo.
- Só a aba atual entra na ordem do Tab. As setas esquerda e direita passam de uma aba a outra e já mostram o conteúdo. Home e End vão à primeira e à última.
- Do conteúdo, Shift+Tab volta para a aba atual. Se o conteúdo não tiver campo ou botão, o próprio painel recebe o foco, com `tabindex="0"`.

**Celular e leitor de tela**
- As abas quebram em mais de uma linha e ficam todas à vista. Não há rolagem lateral nem aba escondida. Em 360 px, os cinco anos ocupam três linhas. No limite da regra, seis abas de duas palavras ficam uma por linha, como uma lista, sem nada cortado.
- O leitor de tela anuncia "Ano 1, aba, selecionada, 1 de 5".
- Use abas para até seis partes do mesmo tipo, com rótulos de até duas palavras. Mais do que isso pede outra organização da tela.
