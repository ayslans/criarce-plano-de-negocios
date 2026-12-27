Tela de prova da entrega 6: Custos, do Financeiro do Plano de Negócios, montada só com componentes do design system. Evolui `src/features/financeiro/components/FormularioCustos.tsx` e `CamposCustosFixos.tsx`, com `CartaoTabela.tsx`, `EditableTable.tsx`, `TabelaTotais.tsx` e `CampoValor.tsx`. Plano da Horta Viva, de Marina Lopes, com dados fictícios.

**O que a tela usa**

| Parte | Componente |
|---|---|
| Menu de etapas, barra, trilha, aviso de salvamento, "Voltar" e "Salvar e continuar" | TelaPreenchimento, navegação entre etapas |
| Cartão de cada seção, "(i)" e orientação aberta | PainelOrientacao |
| Dica do Ivo em Cartões | Personagem, no tamanho mini |
| Os 14 custos fixos e a inadimplência | Campo, com valor alinhado à direita |
| Outros custos fixos, Comissões, Cartões e Outros custos variáveis | Tabela, edição |
| Totais de cada seção | Tabela, totais |
| "Adicionar custo fixo" e os demais | Botao, em contorno |

A tela não tem gráfico, abas nem indicador, porque o app não os usa aqui.

**Estrutura**
- Seis seções, na ordem do app: Custos fixos mensais, Outros custos fixos, Comissões, Cartões, Inadimplência e Outros custos variáveis.
- Os custos fixos ficam em duas colunas, como hoje. No celular, em uma.
- As tabelas têm duas ou três colunas. Ficam em tabela enquanto cabem e viram blocos com 420 px ou menos de largura da tabela, na de duas colunas, e com 560 px ou menos, na de três, com "Remover" e o rótulo no fim de cada bloco.
- Nenhuma seção tem "Sugerir com IA". A dica do Ivo termina com "O ícone (i) traz um exemplo."
- Perguntas, orientações e cálculos são os do app, sem mudança.

**Estados na prévia**
- Tela completa, a partir de 1024 px: orientação de Comissões aberta, Cartões sem itens e com o Ivo, por ser a primeira seção sem resposta, e Outros custos variáveis sem itens. Aviso "Salvo", "há 2 min".
- Tema escuro: trecho com erro na célula "Percentual sobre essa parte, Comissão 2" e aviso "Alterações pendentes".
- Celular, 360 px: Outros custos fixos e Comissões em blocos, Cartões sem itens e com o Ivo e as ações fixas no rodapé. Aviso "Salvando".

**Toque, teclado e leitor de tela**
- Em tabela, a edição segue o padrão de grade do componente Tabela. Em blocos, cada campo e cada "Remover" entram na ordem natural do Tab.
- Valores em reais e percentuais ficam alinhados à direita, com `tabular-nums`, nos campos, nas células e nos totais.
- Os totais são tabelas com nome próprio, como "Totais de Comissões".

**Textos**
- Os textos de tela são os do app, com uma exceção. Texto novo: o rótulo "Remover" nos blocos, A aprovar. A descrição "Licença do software de projeto" é dado fictício.
- Os textos do aviso de salvamento seguem as marcações "A aprovar" de TelaPreenchimento.
- A faixa da prévia separa os estados e não faz parte da tela.
- Os nomes das tabelas repetidas no tema escuro e no celular levam ", tema escuro" ou ", celular" só na prévia, como no componente Tabela.

**Prévia**
- A moldura de 360 px usa container query, como em TelaPreenchimento, e não tem altura fixa.
