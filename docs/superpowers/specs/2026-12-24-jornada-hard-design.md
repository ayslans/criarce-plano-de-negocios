# Jornada Hard: design system, boas-vindas, trilha e mapa

Primeira entrega da evolução do app. Situação: aprovada pelo usuário e implementada em 24/12/2026, com a validação registrada na [fase 10](../../fases/fase-10-jornada-hard.md). Plano de implementação: [`2026-12-24-jornada-hard-entrega-1.md`](../plans/2026-12-24-jornada-hard-entrega-1.md).

## 1. Intenção

O app deixa de se resumir ao plano de negócios e passa a ser a **Jornada Hard**, a jornada de aceleração de hardware do CriarCE, com gamificação. A jornada segue as 11 fases do Edital 01/2025 da Secitece, e o plano de negócios passa a ser uma parte dela.

**Quem usa:** empreendedores das startups selecionadas e, nas próximas entregas, os mentores e a equipe do CriarCE.

**Por que gamificar (hipótese ainda não confirmada pelo usuário):** ajudar a startup a concluir os entregáveis no prazo, sabendo sempre qual é o próximo passo.

## 2. A evolução em seis entregas

| Nº | Entrega | Situação |
|---|---|---|
| P | Protótipo navegável no GitHub Pages, com usuários de teste | Seção 13 |
| 1 | Design system, marca, boas-vindas, trilha e mapa das fases | Este documento |
| 2 | Equipes, com no mínimo 2 pessoas, acesso próprio do mentor, por convite, e vínculo entre mentor e startups, administrado pelo CriarCE | [Especificação própria](2026-12-24-jornada-hard-equipes-e-mentores.md) |
| 3 | Envio de documentos ao mentor, parecer com aceite e prazo, situação de cada fase, missões e selos | [Especificação própria](2026-12-24-envio-parecer-e-avanco.md), em revisão |
| 4 | Documento de Requisitos e Levantamento Técnico, preenchidos em tela com ajuda da IA e exportados em PDF; Lista de Compras, criada pelo mentor e recebida pela startup; dica do Ivo no preenchimento, inclusive nas telas do Plano de Negócios | Especificação própria |
| 5 | Perguntas próprias de cada trilha, a partir dos temas do formulário do BNDES Garagem | Especificação própria |
| 6 | Plano de Negócios no desenho da Jornada Hard: desenho de abas, tabelas, gráficos, indicadores e painel "(i)", e passagem das telas estratégicas e financeiras, uma a uma | Seção 2.3 |

**Passagem entre entregas.** O código de uma entrega começa depois da validação da anterior, porque entregas seguidas mudam os mesmos arquivos. Especificações, decisões e desenhos podem adiantar. Em cada entrega, a ordem é decisão, desenho, código e validação.

A ordem anterior previa boas-vindas e mapa na terceira entrega. Com a escolha "telas novas primeiro", eles vêm para a primeira.

### 2.1 Os quatro documentos

| Documento | Quem preenche | Conteúdo | Disponível na entrega |
|---|---|---|---|
| Plano de Negócios | Empreendedor, com ajuda da IA | As etapas atuais do app | 1 |
| Documento de Requisitos | Empreendedor, com ajuda da IA | Objetivos, requisitos, entregas, escopo negativo, tarefas e aprovação | 4 |
| Levantamento Técnico | Empreendedor, com ajuda da IA | Contexto, abordagens, dados, sugestões, pontos de atenção e o que pesquisar | 4 |
| Lista de Compras | Mentor | Componentes que a startup precisa adquirir | 4 |

- A IA segue a regra atual do plano: sugere por seção, e a pessoa revisa antes de aplicar.
- A Lista de Compras é de leitura para o empreendedor.
- A Lista de Compras depende do perfil do mentor (entrega 2).

### 2.2 O mentor e o parecer

**Acesso próprio.** O mentor entra por uma tela separada da startup e chega a uma área própria, com "Avaliações" e "Startups".
- A conta de mentor é criada só por convite do CriarCE. O tipo de conta é gravado e conferido no servidor a cada pedido; a tela usada para entrar nunca o define.
- O mentor vê só as startups vinculadas a ele e só os documentos enviados para avaliação. Ele não altera o texto da startup.
- Hoje cada conta cifra os próprios dados. A entrega 2 precisa definir como o documento enviado é compartilhado com o mentor sem abrir os que ainda estão em preenchimento.

**Avaliação.** O mentor avalia todos os documentos que a startup preenche: Plano de Negócios, Documento de Requisitos e Levantamento Técnico.

```
Em preenchimento → Em avaliação → Aceito
        ↑               ↓
        └── Ajustes solicitados, com prazo
```

- Cada documento é único, sem versões. Enquanto está em avaliação, a edição fica pausada, para que o mentor avalie um conteúdo estável. Com ajustes solicitados, a edição reabre. Aceito, o documento fica só para leitura.
- O parecer traz resultado, orientação, prazo, autoria e data. O prazo é obrigatório quando há ajustes.
- O parecer enviado não é editado; uma correção gera outro, e o histórico permanece.
- A startup vê o parecer em "Meus documentos" e na fase correspondente. Um e-mail avisa que há parecer novo, sem revelar o conteúdo.
- Proposta: uma fase com documento só é concluída quando ele é aceito.

### 2.3 O Plano de Negócios no novo desenho

A entrega 6 completa a escolha "telas novas primeiro" (seção 4). Ela muda a aparência das telas do plano e preserva o que a startup já respondeu.

- **O que muda:** barra, títulos, campos, cartões, abas, tabelas, gráficos, indicadores e painel "(i)" passam a seguir o design system.
- **O que permanece:** perguntas, regras de validação, cálculos, salvamento automático e endereços das telas. O relatório em PDF mantém o visual atual.
- **Ordem:** primeiro o desenho dos componentes, depois as telas estratégicas e, por fim, as financeiras. Cada tela passa inteira, para que nenhuma misture os dois desenhos.
- **Relação com as demais entregas:** começa depois da dica do Ivo (entrega 4), que altera as mesmas telas, e não depende das perguntas por trilha (entrega 5).

## 3. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- Componentes que as telas novas pedem, construídos sobre os tokens atuais e reunidos em uma página que os mostra.
- Boas-vindas com o Ivo Criativo, guia da jornada, que recebe a pessoa e apresenta o formulário dos dados iniciais.
- Escolha da trilha pelo momento da startup.
- Mapa com as 11 fases do edital e o lugar do plano de negócios em cada uma.
- Marca "Jornada Hard" no app.

**Não objetivos**
- Migrar as telas do plano para os componentes novos (entrega 6).
- Mostrar fase atual, concluída ou bloqueada: isso depende da avaliação do mentor (entregas 2 e 3).
- Acesso do mentor, envio de documentos e parecer (entregas 2 e 3).
- Mudar as perguntas do plano conforme a trilha (entrega 5).
- Inscrição no edital, que ocorre só no formulário oficial.
- Chat com o personagem, presente apenas na imagem de exemplo.
- Animar o Ivo ou criar poses além das cinco entregues.

**Antiobjetivos**
- Prometer na tela algo que o app ainda não faz.
- Impedir quem já usa o app de chegar aos seus planos.
- Trocar a identidade visual do CriarCE por outra.
- Expor em repositório público dados de startups reais ou ilustrações de terceiros.

## 4. Abordagens

| Opção | Resumo | Decisão |
|---|---|---|
| **Telas novas primeiro** | Componentes para as telas novas; o plano migra depois, tela a tela, na entrega 6 | **Escolhida pelo usuário** |
| App inteiro primeiro | Padronizar e migrar todas as telas antes das novas | Descartada: a jornada demoraria a aparecer e telas estáveis seriam alteradas |
| Kit visual pronto | Adotar componentes de terceiros | Descartada: exigiria refazer a identidade por cima dele |

## 5. Fluxo

```
/entrar → /jornada ─ sem perfil ──→ /jornada/boas-vindas → /jornada/trilha → /jornada
                   ─ sem trilha ──→ /jornada/trilha ───────────────────────→ /jornada
                   ─ completa ────→ mapa das fases ⇄ Meus documentos (/planos)
```

- O login por Google, por e-mail e o da demonstração passam a levar a `/jornada`. O caminho escrito em `APP_FRONTEND_URL` deixa de definir o destino; só a origem é usada. O `.env` existente continua válido.
- `/planos` continua acessível direto, sem exigir o perfil. Quem já tem conta vê as boas-vindas no próximo login e pode seguir para os planos pelo link "Ver meus documentos".
- A barra superior tem duas opções: "Jornada" e "Meus documentos". Nesta entrega, "Meus documentos" abre `/planos`, que recebe esse título e mostra a seção "Plano de Negócios" com a lista atual. Os outros três documentos entram na mesma tela na entrega 4, para que a tela não prometa o que ainda não existe. O endereço `/planos` não muda.
- `/jornada` exige sessão, como `/planos`.
- Abrir `/jornada/trilha` sem perfil leva às boas-vindas. Abrir as boas-vindas ou a trilha já preenchidas permite editar.

## 6. Telas

### 6.1 Boas-vindas (`/jornada/boas-vindas`)

Sem barra lateral. Em desktop, personagem à esquerda e formulário à direita; em celular, personagem menor acima do formulário. No topo, logo, "Jornada Hard" e o passo "1 de 2".

**Fala do personagem:** "Boas-vindas à Jornada Hard! Sou o Ivo e vou acompanhar você da ideia ao DemoDay. Para começar, como podemos chamar você?" Com o nome preenchido, a fala passa a "Prazer, {nome}! Agora me conte um pouco sobre a sua startup."

| Campo | Regra |
|---|---|
| Nome | Obrigatório, até 120 caracteres; sugerido a partir da conta Google, quando houver |
| Nome da startup | Obrigatório, até 120 caracteres |
| Seu papel na startup | Obrigatório, até 80 caracteres, texto livre |
| Cidade | Obrigatório, até 80 caracteres |
| Telefone | Opcional, com DDD, 10 ou 11 dígitos |
| Tenho 18 anos ou mais | Confirmação obrigatória, conforme o item 5.1 do edital |

- Texto de finalidade, junto ao formulário: "Usamos estes dados para identificar você e sua startup na jornada. Você pode alterá-los quando quiser."
- CPF, RG, CNPJ, raça, gênero e data de nascimento não são pedidos.
- Ação: "Continuar". Se a gravação falhar, os campos permanecem preenchidos e a tela explica o que fazer.

### 6.2 Trilha (`/jornada/trilha`)

Personagem à esquerda e duas opções à direita; em celular, uma abaixo da outra. Título: "Em qual momento a sua startup está hoje?"

| | Ideação e Desenvolvimento | Operação e Tração |
|---|---|---|
| Etiqueta | Ideia ou protótipo | Clientes e receita |
| Descrição | Tirar a ideia do papel, validar hipóteses e construir o protótipo inicial. | Ampliar um produto ou serviço que já está no mercado. |
| Itens | Ideia, rascunho ou protótipo em testes; ainda sem clientes pagantes; foco em validar o problema e a solução | Solução lançada e em uso; faturamento ativo ou recorrente; foco em escala e expansão comercial |
| Ação | Seguir em Ideação | Seguir em Tração |

As duas opções têm o mesmo destaque visual. Um texto informa que a trilha pode ser trocada depois sem perder respostas. A tela não promete formulário mais curto ou completo, porque isso só existe na entrega 5.

### 6.3 Mapa (`/jornada`)

- O Ivo cumprimenta pelo nome e sugere um ponto de partida, sem mencionar avanço.
- Saudação com o nome, a startup e a trilha, com links para editar perfil e trilha.
- As 11 fases em sequência numerada, com nome, resumo e marca de verificação nas fases 6, 7 e 8. Em desktop, um caminho em grade; em celular, uma linha vertical.
- As fases que usam o plano mostram o que preencher nele e levam a `/planos`.
- Um aviso informa que o avanço de cada fase é avaliado pela equipe do CriarCE.

| Fase | Resumo | No plano de negócios |
|---|---|---|
| 1. Desenvolvimento de Hardware | Visão prática do caminho, da concepção à fabricação. | |
| 2. Descoberta do problema e do cliente | Definir o problema real e quem convive com ele. | Mercado |
| 3. Business Model Canvas | Organizar o modelo de negócio em um único quadro. | Sumário e Marketing |
| 4. Pesquisa e Benchmark | Conhecer o mercado e comparar soluções. | Mercado e Análise FOFA |
| 5. Levantamento de Requisitos | Registrar o que o produto precisa fazer. | |
| 6. Prova de Conceito | Construir o protótipo que confirma a viabilidade técnica. Com verificação. | |
| 7. Design de Case e Mecânico | Desenvolver a forma física e as peças do produto. Com verificação. | |
| 8. Produto Mínimo Viável | Validar a proposta de valor com quem vai usar. Com validação. | |
| 9. Propriedade Intelectual | Proteger as inovações desenvolvidas. | |
| 10. Retorno, fabricação e lançamento | Planejar viabilidade financeira, montagem e entrada no mercado. | Operacional e Financeiro |
| 11. DemoDay | Apresentar o produto à sociedade e a investidores. | Relatório |

A relação com o plano é proposta deste documento; o edital não a define.

## 7. Design system

**Cores do logo em primeiro lugar:** grafite `#161A1E`, azul `#2AAAE2`, vermelho `#FF0000` e branco passam a conduzir a identidade em todo o app, inclusive nas telas do plano. A barra superior é grafite nos dois temas, com fio azul à esquerda e vermelho à direita. O vermelho do logo marca o passo atual e a opção escolhida, só em formas; em textos e erros, o mesmo matiz aparece em um tom de leitura. As cores de situação usam só o azul e o vermelho do logo, mais os neutros: lucro e confirmação em azul, prejuízo, erro e ajuste em vermelho. O verde fica na assinatura do Governo do Ceará, na palavra "Ceará" da frase de abertura da entrada e na capa do relatório. Os valores e usos estão no design system "Jornada Hard" do Claude e passam para `docs/tokens.json` e `src/app/globals.css`. O relatório em PDF mantém as cores atuais.

**Base mantida:** temas claro e escuro, fonte do sistema, pílula nos botões, raio de 12 px, curva e durações de `docs/tokens.json`. `docs/tokens.json` ainda cita Sora e Inter, que o app não usa; passa a registrar a fonte do sistema.

**Componentes novos, em `src/components/ui/`**

| Componente | Papel |
|---|---|
| `Personagem` | Ivo Criativo com balão de fala; nesta entrega, poses "acenando", "apontando" e "frente" |
| `CartaoEscolha` | Opção com etiqueta, ícone, título, descrição, itens e ação; indica a escolha atual |
| `Passos` | Posição em uma sequência, com texto "Passo 1 de 2" |
| `Etiqueta` | Pílula informativa nos tons neutro, info, marca, alerta e aceito |
| `CartaoFase` | Fase do mapa, com número, resumo, verificação e ligação com o plano |

`Topbar` recebe a barra grafite com o logo à esquerda. `CampoFormulario` ganha os tipos telefone e confirmação. Ícones vêm do Phosphor, já instalado. Nenhuma dependência npm nova.

**Página viva:** `/design-system`, sem login e sem dados de pessoas, com tokens e componentes novos nos dois temas. Fica fora dos buscadores e entra também na demonstração do GitHub Pages.

**Ivo Criativo:** guia da startup em toda a jornada, com a ilustração enviada pelo usuário e cinco poses em WebP com fundo transparente: acenando, frente, apontando, pensando e aprovando. Fica sobre um hexágono azul do logo. Nesta entrega aparece em boas-vindas, trilha e mapa; nas entregas 3 e 4, também em documentos, preenchimento, envio e parecer. Não aparece na área do mentor, nos relatórios em PDF nem em mensagens de erro. A fala é fixa por tela e nunca interpreta o parecer. As telas estão no design system "Jornada Hard". As demais imagens recebidas antes, com assinaturas de autores e marcas, não entram no repositório.

**Marca:** "Jornada Hard" substitui "Plano de Negócios" no topo, na tela de entrada, no título da aba e no README. O relatório e o rodapé do PDF continuam "Plano de Negócios", que é o nome do documento. O nome do repositório e o endereço da demonstração não mudam.

## 8. Dados e API

- `GET /api/jornada` devolve `{ "jornada": Jornada | null, "nomeSugerido": string | null }`.
- `PUT /api/jornada` grava a jornada inteira e devolve a versão gravada. Repetir o pedido produz o mesmo resultado.
- `Jornada = { perfil: { nome, startup, papel, cidade, telefone, maiorDeIdade }, trilha: "ideacao" | "tracao" | null }`.
- Uma tabela nova guarda uma linha por conta, com isolamento por RLS e o conteúdo cifrado com a chave da conta, como os planos.
- Na demonstração, os dados ficam só no navegador.
- Perfil e trilha não vão para log nem para a OpenAI.

Na entrega 2, cidade, trilha e nome da startup passam à equipe, conforme a [especificação dela](2026-12-24-jornada-hard-equipes-e-mentores.md).

## 9. Restrições

- Next 16.5.3, conforme a documentação em `node_modules/next/dist/docs/`; TypeScript `strict`, sem `any`; Python com `mypy --strict`.
- Contraste WCAG AA, foco visível, alvos de 44 px, uso completo por teclado e movimento desligado com `prefers-reduced-motion`.
- O personagem é decorativo: sua fala é texto real e a tela funciona sem a imagem. A troca da fala não interrompe quem usa leitor de tela enquanto digita.
- Sem rolagem horizontal em 360, 768, 1024 e 1440 px.
- Textos em português do Brasil, sem travessão.
- Exemplos e testes usam apenas dados fictícios.

## 10. Pontos que quem construir precisa conhecer

- `analisarCaminho` em `src/lib/etapas.ts` leria `/jornada` como o id de um plano; precisa reconhecer só `/planos`.
- `src/proxy.ts` protege apenas `/planos`; precisa incluir `/jornada`.
- A exportação estática não executa redirecionamento no servidor: a decisão entre boas-vindas, trilha e mapa ocorre no navegador.
- `scripts/smoke-stack.sh` deve conferir também `/jornada` sem sessão.

## 11. Critérios de aceite

1. Conta nova entra, preenche as boas-vindas, escolhe a trilha e chega ao mapa.
2. Sair e entrar de novo leva direto ao mapa, com os dados salvos.
3. Conta existente chega aos seus planos sem preencher o perfil.
4. Uma conta nunca lê a jornada de outra.
5. Sessão encerrada ou falha de rede não apaga o que foi digitado.
6. O fluxo funciona na demonstração, por teclado, nos dois temas e em 360 px.
7. As telas e os cálculos do plano permanecem iguais, exceto a marca, a barra superior e a paleta.

## 12. Em aberto, sem impedir esta entrega

- Lista oficial de entregáveis por fase, citada mas não detalhada no edital (entrega 3).
- Outros documentos produzidos na jornada, além dos quatro da seção 2.1 (entrega 4).
- Quem conclui as fases sem documento, como as de protótipo, e o que acontece quando um prazo vence (entrega 3).
- Campos da Lista de Compras, como quantidade, referência, valor e situação da compra (entrega 4).
- Alternativas de múltipla escolha e régua de avaliação do questionário de startups (entrega 5).
- Validação do texto de finalidade dos dados pelo CriarCE ([#111](https://github.com/ayslans/criarce-plano-de-negocios/issues/111)), antes de abrir o app ao público. Até a decisão, a tela mantém o texto da seção 6.1.
- Direito de uso da ilustração do Ivo em repositório público: autorizado pelo CriarCE, conforme confirmação do usuário em 24/12/2026.

## 13. Protótipo navegável

Pedido do usuário em 24/12/2026, antes do plano da primeira entrega: uma versão real do app em `github.io`, com usuários de teste na tela de entrada.

**Abordagens**

| Opção | Resumo | Decisão |
|---|---|---|
| **Evoluir a demonstração do app** | As telas novas são construídas no próprio Next e publicadas pelo `pages.yml`, com dados no navegador | **Proposta**: o código serve às entregas seguintes |
| Páginas estáticas separadas | Ligar as prévias do design system em HTML | Descartada: não seria o app e o trabalho se perderia |
| Publicar com servidor | Hospedar a API e contas de teste reais | Descartada: o GitHub Pages não executa servidor |

**Escopo.** Etapas 1 a 8 do blueprint: boas-vindas, trilha, mapa, Meus documentos, preenchimento, envio, avaliação e parecer. O Plano de Negócios usa as telas atuais. O Documento de Requisitos e o Levantamento Técnico têm uma seção de texto por item da tabela 2.1. A Lista de Compras aparece como "Aguardando o mentor".

**Usuários de teste.** Marina Lopes (Horta Viva, primeiro acesso), Caio Torres (Maré Clara, jornada em andamento) e Helena Prado (mentora). Todos são fictícios e entram com um clique, sem senha, para que nenhuma credencial seja digitada ou publicada.

**Limites**
- Os dados ficam no `localStorage`, em um registro próprio do protótipo. "Recomeçar" restaura só esse registro e os dois planos do protótipo, depois de confirmação. Planos salvos na demonstração anterior não são tocados.
- Os documentos são os mesmos em todas as abas, e o usuário escolhido é de cada aba. Sem espaço ou sem acesso ao armazenamento do navegador, o protótipo segue na memória e avisa.
- A sugestão da IA vale para o Documento de Requisitos e o Levantamento Técnico. No Plano de Negócios, uma nota indica onde experimentar.
- A sugestão da IA é um texto fixo e identificado como exemplo. Nenhum e-mail é enviado. Nenhum pedido sai para a API.
- O tipo de conta do protótipo é só uma escolha de percurso. No app com servidor, ele continua definido e conferido no servidor (RF66), e os usuários de teste não aparecem.
- As rotas `/mentor` e `/documentos` existem só no protótipo. No app com servidor, respondem "não encontrado". `/jornada`, a paleta e a marca "Jornada Hard" valem nos dois desde a primeira entrega.
- As cinco poses do Ivo ficam em `public/personagem/`, com o uso autorizado em 24/12/2026.

**Aceite.** Critérios V1.1 a V1.7, e os de E1 a E5, E7, E8, E11.1, M3 e M4 que não dependem de servidor. Conferência por teclado, nos dois temas e em 360 px.
