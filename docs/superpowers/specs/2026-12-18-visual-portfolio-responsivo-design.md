# Design: entrada no estilo do portfólio e app responsivo

Data: 2026-12-18 · Status: aprovado pelo usuário

## Intenção
Aproximar o app da identidade real do portfólio `criarce.info` e torná-lo confortável em celular, tablet e computador.

## Decisões do usuário
- Entrada (`/entrar`) em fundo preto, como o portfólio; app em tema claro por padrão (escuro continua opcional).
- Usar as fotos reais do portfólio (baixadas com autorização do usuário).

## Abordagens
| Opção | Decisão |
|---|---|
| A. Tudo preto por padrão | Descartada pelo usuário: cansa em formulários e tabelas longas |
| **B. Entrada preta, app claro com os elementos do portfólio** | **Escolhida** |

## Entrada
- Preto (`#000`), texto branco, título em maiúsculas pesadas com "CEARÁ" em `verde-ceara`, botão em pílula.
- Desktop (≥1024 px): coluna esquerda com logo, título e formulário; coluna direita com carrossel vertical infinito de cartões com foto real, nome, etiqueta branca do segmento e uma linha de descrição.
- Mobile: coluna única; fotos em faixa horizontal com rolagem por toque e snap.
- Rodapé com o logo real do Governo do Ceará (`public/portfolio/gov-ceara.webp`).
- Dados: 19 startups com texto no portfólio, em `src/features/entrada/startups-portfolio.ts`; fotos em `public/portfolio/*.webp` (960 px).

## App
- Tipografia: pilha de fonte do sistema do portfólio (`ui-sans-serif, system-ui, ...`) no lugar de Sora e Inter; títulos de página em maiúsculas pesadas.
- Mobile (<1024 px): menu lateral vira gaveta aberta por botão no topo; "Voltar" e "Salvar e continuar" fixos no rodapé; formulários em uma coluna; tabelas com rolagem horizontal e primeira coluna fixa; cartões de indicadores 1, 2 e 3 colunas por largura.
- Movimento: entrada de conteúdo (opacidade e 16 px, 500 ms, cascata de 80 ms), barra de progresso que preenche ao abrir, botão redondo azul de voltar ao topo em páginas longas; tudo desligado com `prefers-reduced-motion`.
- Larguras verificadas: 360, 768, 1024 e 1440 px.

## Fora do escopo
Autenticação real; novas telas; mudança do motor de cálculo.

## Chamadas minhas
- Remover a dependência de fontes do Google (o build deixa de precisar de rede para fontes).
- Gaveta móvel construída com o `Dialog` já disponível via Base UI, sem nova biblioteca.
- Fotos convertidas para WebP 960 px (cerca de 1 MB no total).
