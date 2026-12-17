# Design: anotação de telas e design system do app Plano de Negócios CriarCE

Data: 2026-12-14
Status: aguardando aprovação

## 1. Intenção

O CriarCE, incubadora pública de hardware ligada à Secitece (Secretaria da Ciência, Tecnologia e Educação Superior do Ceará), acompanha startups em estágio inicial. Hoje o plano de negócios é feito na planilha SEBRAE `Plano-de-Negocios-2026 (1).xlsx` (48 abas). O objetivo é transformar esse modelo em um app web, e este trabalho entrega o material que orienta o desenvolvimento: um design system novo, baseado na marca CriarCE, e a anotação de cada tela do app.

O app atende três papéis:

- **Startup:** preenche o plano, etapa por etapa.
- **Consultor do CriarCE:** avalia cada bloco (Regular, Bom, Ótimo, como na lista `Mensagem` da planilha) e escreve o parecer final.
- **Administrador:** mantém as tabelas de cálculo que mudam com a legislação (alíquotas, encargos, limites de regime).

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- Design system com tokens em dois temas (claro e escuro), componentes e movimento, derivado do logo original e do portfólio `criarce.info`.
- Uma ficha por tela (cerca de 38), com campos, regras, fórmulas, componentes, estados e permissões, suficiente para um desenvolvedor implementar sem abrir a planilha.
- Documento do motor de cálculo: toda fórmula da planilha que alimenta mais de uma tela, reescrita em linguagem clara, com rastreio até a aba e a célula de origem.
- Página visual publicada (artifact) com o design system vivo e o esboço anotado de cada tela, apontando para as fichas.

**Não objetivos**
- Implementar o app, escolher stack de backend ou banco de dados.
- Protótipo de alta fidelidade de todas as telas: os esboços são wireframes com os componentes do design system aplicados.
- Corrigir a legislação tributária. As fichas registram o que a planilha faz e marcam o que está desatualizado; a atualização fica com o administrador do app.

**Antiobjetivos (falharia mesmo se "funcionasse")**
- Reproduzir a planilha como um formulário gigante sem guia de etapas.
- Usar o vermelho da marca como cor de destaque, confundindo com número negativo.
- Fichas e página visual dizendo coisas diferentes: a página nunca repete regras, só cita o código da ficha.
- Visual genérico sem a identidade CriarCE e do Governo do Ceará.

## 3. Restrições

- Plataforma do app: web responsivo, desktop primeiro, funcional em tablet (decisão do design, sem objeção do usuário).
- Marca: logo original do CriarCE (`assets/logo-criarce-original.webp`) sempre no canto superior direito com o nome "Plano de Negócios"; assinatura institucional "Governo do Ceará · Secitece" no rodapé à direita.
- Acessibilidade: contraste mínimo WCAG AA para texto (4,5:1) e componentes (3:1); todo movimento desligado com `prefers-reduced-motion`.
- Idioma: português do Brasil, sem travessão nos textos de interface; números em formato brasileiro (R$ 1.234,56).
- A planilha é a fonte da lógica de negócio. Divergências com a legislação atual são registradas, não silenciosamente corrigidas.

## 4. Abordagens consideradas

### 4.1 Direção visual
| Opção | Resumo | Decisão |
|---|---|---|
| A · Noite | Tudo escuro, fiel à foto da marca | Descartada: cansa em formulário longo, ruim para imprimir |
| B · Dia com assinatura | Área clara, menu grafite | Base aproveitada |
| **C · Dois temas** | B com tema claro e escuro alternáveis | **Escolhida pelo usuário** |

### 4.2 Fidelidade à planilha
| Opção | Decisão |
|---|---|
| Fiel 1 a 1 (35 telas) | Descartada: mantém telas de varejo que pouco servem a startup de hardware |
| **Base fiel + extras** | **Escolhida:** mesma lógica e cálculos, telas de varejo opcionais, extras para startup |

### 4.3 Formato de entrega
| Opção | Decisão |
|---|---|
| A · Só Markdown | Descartada: coordenação e Secitece não conseguem avaliar |
| B · Só página visual | Descartada: regras ficam presas na página |
| **C · Os dois, com uma fonte só** | **Escolhida:** Markdown e `tokens.json` são a referência; a página mostra e cita os códigos das fichas |

## 5. Decisões do design system

### 5.1 Cores (camada primitiva)
| Token | Valor | Origem |
|---|---|---|
| `preto` | `#000000` | fundo do portfólio |
| `grafite` | `#1A1D21` | hexágono do logo |
| `grafite-900` | `#111827` | superfícies escuras do portfólio |
| `azul-500` | `#2AAAE2` | borda esquerda do logo, botões do portfólio |
| `azul-600` | `#1679AC` | derivado para contraste com texto branco |
| `vermelho-marca` | `#FF0000` | borda direita do logo (uso exclusivo no logo e no brilho) |
| `verde-ceara` | `#0F8E4A` | "CEARÁ" e hover do portfólio |
| `negativo` | `#E5484D` claro / `#FF6B6B` escuro | semântica de prejuízo |
| `positivo` | `#0F8E4A` claro / `#3DD68C` escuro | semântica de lucro |

### 5.2 Cores (camada semântica, por tema)
Papéis mínimos: `fundo`, `superficie`, `superficie-elevada`, `borda`, `texto`, `texto-suave`, `acao` (claro `azul-600` com texto branco; escuro `azul-500` com texto preto), `acao-hover` (`verde-ceara`), `foco`, `positivo`, `negativo`, `alerta`, `info`. Componentes usam somente tokens semânticos.

### 5.3 Tipografia
- Títulos: Sora (600/700/800). Título de destaque em maiúsculas, peso 800, como no portfólio.
- Texto e números: Inter (400/500/600/700), com `font-variant-numeric: tabular-nums` em toda coluna de valores.

### 5.4 Forma e assinatura
- Botões e etiquetas em pílula (`border-radius: 999px`), texto maiúsculo semibold.
- Cards com raio de 12 px.
- **Brilho bicolor do logo** (sombra azul embaixo à esquerda, vermelha em cima à direita) só em momentos-marco: plano enviado ao consultor, etapa aprovada, parecer final.
- Etiquetas de segmento com os valores do portfólio: HEALTHTECH, EDTECH, ASSISTIVE TECH, AGTECH E IOT, TI E MARKETING, COMUNICAÇÃO B2B, ENERGIAS RENOVÁVEIS E ROBÓTICA, entre outros.

### 5.5 Movimento (extraído de `criarce.info`)
- Curva padrão `cubic-bezier(.4,0,.2,1)`.
- Durações: 150 ms (cor, botão), 300 ms (card), 500 ms (entrada de conteúdo), 700 ms (troca de etapa).
- Hover de card: sobe 4 px, borda `azul-500`. Hover de botão: fundo `verde-ceara`.
- Entrada de conteúdo: opacidade 0 e deslocamento de 16 px para cima, em cascata de 80 ms.
- Barra de progresso da etapa preenche ao abrir.
- Carrossel vertical infinito (40 s, pausa no hover) apenas na tela de entrada, com startups do portfólio.

### 5.6 Layout base (aprovado na v2 do mockup)
- Superior esquerdo: localização ("Etapa 5 · Financeiro › DRE").
- Superior direito: "Plano de Negócios" + logo CriarCE.
- Menu lateral com as 6 etapas e progresso por etapa; alternador de tema no rodapé do menu.
- Conteúdo, depois bloco "Avaliação do consultor", depois ações ("Voltar", "Salvar e continuar").
- Rodapé: "SEU PLANO QUE IMPULSIONA O CEARÁ" pequeno à esquerda ("IMPULSIONA" em `verde-ceara`), assinatura do Governo à direita.

## 6. Mapa de telas

Código: `T{etapa}.{nn}`. ★ = extra para startup. ⊘ = opcional, escondida por padrão. "Origem" é a aba da planilha.

| Código | Tela | Origem |
|---|---|---|
| T0.01 | Entrada e login (carrossel do portfólio) | Capa ★ |
| T0.02 | Painel da startup | Menu |
| T0.03 | Painel do consultor (startups, pendências) ★ | novo |
| T0.04 | Administração de tabelas de cálculo ★ | Aliquotas, Calculo Encargos |
| T1.01 | Capa do plano (empresa, data de início) | Capa |
| T1.02 | Sumário executivo | Sumário Executivo |
| T1.03 | Estágio da startup (maturidade do protótipo, equipe) ★ | novo |
| T2.01 | Necessidades e ciclo de vida | Identificação das Necessidades |
| T2.02 | Segmentação de mercado | Segmentação de Mercado-Clientes |
| T2.03 | Clientes pessoa física | ConsumidoresPF |
| T2.04 | Clientes pessoa jurídica | ConsumidoresPJ |
| T2.05 | Fornecedores | Fornecedor |
| T2.06 | Concorrentes | Concorrentes |
| T2.07 | Validação com clientes ★ | novo |
| T3.01 | Matriz FOFA | FOFA |
| T3.02 | Produto e valor ao cliente | Estratégia de Produto - Valor |
| T3.03 | Preço | Estratégia de Preço |
| T3.04 | Promoção | Estratégia de Promoção |
| T3.05 | Comunicação | Estratégia de Comunicação |
| T3.06 | Canais de venda (ponto comercial ⊘) | Estratégia de Distribuição |
| T3.07 | Força de vendas | Força de Vendas |
| T4.01 | Processo operacional | POperacional, ProcessoOperacional |
| T4.02 | Protótipo e produção ★ (lay-out ⊘) | Lay-out |
| T5.01 | Investimento fixo | InvestFixo |
| T5.02 | Prazos e estoques | PrazosEstoques |
| T5.03 | Faturamento | Faturamento |
| T5.04 | Mão de obra e pró-labore (orçamento familiar ⊘) | MaodeObra, Previsão ProLabore |
| T5.05 | Custos fixos | CustoFixo |
| T5.06 | Comissões e custos variáveis | OutrosCVs |
| T5.07 | Tributos (passo a passo MEI, Simples, Presumido, Real) | TributosSimples, TributosEI, TributosPres, TributosReal, Tributos, ImpostoDetalhado |
| T5.08 | Fomento e editais ★ | novo |
| T5.09 | Financiamento | Financiamento |
| T5.10 | DRE | DRE |
| T5.11 | Projeção de 5 anos (abas por ano) | Sazonalidade 1 a 5, Plan1 |
| T5.12 | Indicadores e cenários | Indicadores |
| T6.01 | Parecer do consultor | Parecer |
| T6.02 | Exportar plano (PDF) ★ | novo |

Abas que viram motor de cálculo, sem tela: `Plan1`, `Plan2` (vazia), `Aliquotas`, `Calculo Encargos`, e os nomes definidos da pasta (`Faturamento`, `CMV`, `CDT`, `Rbruta`, `Folha`, `ProLabore`, `Financ.*`, `Fin2..4.*`, `InvestimentoTotal`, `mc`, `Esimples`, `EEI`, `Eanexo4/5` etc.).

## 7. Entregáveis e estrutura

```
docs/
  design-system.md        regras de uso, componentes, estados, acessibilidade
  tokens.json             primitivos + semânticos (claro/escuro) + movimento + tipografia
  calculos.md             motor de cálculo: cada fórmula em linguagem clara, com origem (aba!célula)
  telas/
    README.md             índice com códigos, etapas e papéis
    T0.01-entrada.md ... T6.02-exportar.md
assets/
  logo-criarce-original.webp
site/
  index.html              página publicada: design system vivo + galeria de esboços anotados
```

**Modelo de ficha de tela** (todas seguem esta ordem):
1. Código, nome, etapa, origem na planilha.
2. Objetivo da tela em uma frase.
3. Papéis: quem vê, quem edita, quem avalia.
4. Campos: rótulo, tipo (texto longo, número, moeda, percentual, data, seleção, matriz de marcação), obrigatório, validação, valor inicial, texto de ajuda (vindo das instruções da planilha).
5. Cálculos: referência a `calculos.md` por identificador (ex.: `C-DRE-03`), nunca a fórmula repetida.
6. Componentes do design system usados.
7. Estados: vazio, preenchendo, erro de validação, salvo, avaliado pelo consultor.
8. Navegação: de onde vem, para onde vai, dependências (ex.: DRE exige Faturamento e Custos fixos).
9. Pontos de atenção: divergências e desatualizações encontradas na planilha.

**Página visual:** cada esboço tem marcadores numerados; cada nota começa pelo código da ficha (ex.: "T5.10 · Campo Resultado: ver C-DRE-08").

## 8. Pontos de atenção já identificados na planilha
- ICMS fixo para o Paraná (18/12/7%) em `TributosPres`, incompatível com startup cearense.
- Tabelas do Simples, limite do MEI (R$ 81 mil) e alíquotas de encargos fixas e antigas; reforma tributária (CBS/IBS) em transição a partir de 2026.
- Datas de `Sazonalidade` somam 30 ou 31 dias em vez de meses de calendário.
- Projeção dos anos 2 a 5 repete a receita do DRE com o mesmo índice sazonal, sem crescimento.
- Referência `Comissões.Total` em `MaodeObra` aponta para aba inexistente.
- Faixas de lucro do Lucro Real fixas em R$ 240 mil/ano.

## 8A. Decisões tomadas na revisão (chamadas do design, sujeitas a correção)

- **Telas extras e cálculo.** T1.03 usa a escala TRL 1 a 9 (nível de maturidade tecnológica) e não alimenta cálculos. T5.08 registra fomento não reembolsável (edital, subvenção, bolsa) e alimenta a linha "Aporte de Capital" da projeção (já existente em `Sazonalidade!C18`) e reduz o capital próprio em Indicadores; fomento reembolsável entra como Financiamento 2 ou 3 (`Fin2`, `Fin3`, já previstos em `Plan1`). T2.07 e T4.02 são qualitativas. T0.03 lista startups vinculadas ao consultor com o estado de cada etapa.
- **Telas opcionais (⊘).** A startup liga ou desliga; o consultor vê o estado. Desligadas, os valores correspondentes passam a ser informados diretamente: aluguel e condomínio em T5.05, pró-labore como valor fixo em T5.04. Nenhum cálculo depende de tela desligada.
- **Contas e planos.** Uma startup tem vários membros com o mesmo papel. Cada envio ao consultor congela uma versão do plano; o PDF (T6.02) exporta a versão escolhida, por padrão a última avaliada. O administrador vincula consultores a startups.

## 9. O que fica com quem constrói
- Fidelidade visual dos esboços (wireframe com componentes reais é suficiente).
- Nomenclatura interna dos componentes e organização do `tokens.json`, desde que siga primitivos e semânticos.
- Ordem de produção das fichas.
- Textos de ajuda: adaptar as instruções da planilha para linguagem de startup, sem mudar o sentido.
