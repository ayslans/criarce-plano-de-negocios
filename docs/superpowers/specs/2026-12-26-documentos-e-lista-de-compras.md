# Jornada Hard: novos documentos e Lista de Compras

Quarta entrega da evolução do app. Situação: proposta, aguarda aprovação. Complementa a [especificação geral](2026-12-24-jornada-hard-design.md), seção 2.1, e a da [entrega 3](2026-12-24-envio-parecer-e-avanco.md). Tickets: [#144](https://github.com/ayslans/criarce-plano-de-negocios/issues/144) a [#154](https://github.com/ayslans/criarce-plano-de-negocios/issues/154) e [#162](https://github.com/ayslans/criarce-plano-de-negocios/issues/162).

## 1. Intenção

A startup já envia o Plano de Negócios e recebe o parecer. Faltam os outros três documentos da jornada: dois que ela escreve, e um que ela recebe do mentor. Com eles, a startup registra o que o produto precisa fazer, compara os caminhos técnicos e sabe o que comprar para montar o protótipo.

**Quem usa:** a equipe da startup e o mentor vinculado.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- A startup preenche o Documento de Requisitos e o Levantamento Técnico, com orientação "(i)", dica do Ivo e sugestão da IA (E10.1, E5.1, RF32, RF46).
- Os dois percorrem o ciclo de envio e parecer da entrega 3, sem regras novas, e geram PDF (E10.2, RF33).
- O mentor monta e envia a Lista de Compras. A IA pesquisa preços e lojas para cada item, e o mentor revisa antes de enviar (M5, RF76, RF77).
- A startup consulta a lista e os envios anteriores, só para leitura (E11, RF78, RF79).
- As telas do Plano de Negócios ganham a dica do Ivo (E5.1).

**Não objetivos**
- Perguntas por trilha (entrega 5) e novo desenho das telas do plano (entrega 6).
- Compra, pagamento, frete, total da lista e acompanhamento de preços depois do envio.
- PDF da Lista de Compras e outros documentos além dos quatro.
- Aviso por e-mail ao mentor quando um documento é enviado.

**Antiobjetivos**
- Mostrar um preço ou um link que a IA inventou.
- A startup ver a lista antes de o mentor enviá-la.
- O texto de um colega se perder na entrada em uma equipe.
- Um preço antigo parecer atual.

## 3. Decisões

O usuário escolheu D1 a D4 em 26/12/2026. As demais são propostas deste documento.

| Nº | Assunto | Escolha | Motivo |
|---|---|---|---|
| D1 | Itens da Lista de Compras | **O mentor informa item, quantidade e link. A IA acrescenta os três principais preços e onde comprar** | Escolha do usuário |
| D2 | Correção da lista enviada | **Novo envio, com histórico visível** para a startup | Escolha do usuário |
| D3 | Aceite do Levantamento Técnico | **Não conclui nenhuma fase.** O do Documento de Requisitos conclui a fase 5 | Escolha do usuário |
| D4 | Documento repetido na entrada em uma equipe | **Vale o da equipe.** O da pessoa fica guardado na conta dela e volta se ela sair. A tela avisa antes | Escolha do usuário |
| D5 | O que são "os três principais preços" | Até três ofertas de lojas diferentes que vendem no Brasil, da mais barata à mais cara. Se a pesquisa achar menos, mostra menos | Mais claro do que preencher com resultados fracos |
| D6 | Revisão dos preços | O mentor pesquisa, confere e pode retirar uma oferta antes de enviar. Nada é pesquisado depois do envio | Mantém a regra de que o texto da IA só entra depois da revisão |
| D7 | Consentimento | Novo texto e nova versão. Para a startup, cita os três documentos. Para o mentor, trata da pesquisa de preços | Quem já aceitou decide de novo sobre o uso ampliado |
| D8 | O que a IA recebe nos documentos | A seção pedida, o resumo do negócio e o setor. Vêm do plano da jornada ou, antes do primeiro envio, do plano alterado por último | É o que já vai hoje no plano |
| D9 | "Tarefas" e "Aprovação" | Também têm sugestão da IA, com o aviso de evitar nomes de pessoas | O conteúdo é técnico |
| D10 | Tamanho | Um texto por seção, até 10.000 caracteres | Folga para um documento real, e proteção do servidor |
| D11 | Quando exportar o PDF | Em qualquer situação. O que falta aparece só na tela | Igual ao plano |
| D12 | Aviso da lista | E-mail para cada pessoa da equipe, sem os itens, na mesma fila dos pareceres | O blueprint diz "Recebe o aviso", e a fila já existe |
| D13 | Rascunho da lista | Fica no servidor, visível só ao mentor vinculado. Se o vínculo muda, o próximo mentor continua dele | Montar a lista leva tempo, e a startup não recomeça |
| D14 | Dica do Ivo | Uma por tela, no fim da primeira seção sem resposta, com a finalidade que a orientação "(i)" já traz | Um só texto para manter |

**Alinhamento com o design system: Amplia, com uma exceção.** A pesquisa de preços é nova. O histórico da lista (D2) diverge da regra "Cada documento é único e não tem versões", que passa a valer só para os três documentos da startup. Tudo entra em regras, histórias, requisitos, blueprint e desenhos antes do código (seção 12, parte 0).

## 4. Abordagens

### 4.1 Onde guardar os dois documentos

| Opção | Resumo | Decisão |
|---|---|---|
| **Na guarda que o plano já usa** | Mesmas tabelas cifradas, versões e isolamento, com o tipo do documento | **Proposta**: envio, parecer, passagem e leitura do mentor já funcionam sobre ela |
| Uma tabela nova | Um documento por linha, com colunas próprias | Descartada: repetiria versões, cifra, isolamento e passagem |

### 4.2 De onde vêm os preços

| Opção | Resumo | Decisão |
|---|---|---|
| **Pesquisa na web da OpenAI** | A mesma conta e a mesma biblioteca. A resposta traz os endereços consultados | **Proposta**: nenhum fornecedor novo, e o servidor confere cada link com os endereços consultados |
| API de um comparador de preços | Dados estruturados | Descartada por ora: outro contrato, outra chave e cobertura limitada de componentes |
| Perguntar ao modelo, sem pesquisa | Resposta imediata | Descartada: o modelo inventaria preços e links |

**Primeiro passo da parte 4:** um teste com a chave real, executado pelo usuário, com cerca de dez componentes comuns. Ele confirma se a pesquisa funciona com o modelo atual no formato pedido e se os preços conferem com os sites. O resultado volta ao usuário antes da construção da tela. Se for fraco, a escolha entre outro modelo e outra fonte é dele.

## 5. Os dois documentos

- Cada conta tem no máximo um documento de cada tipo. A conta é a da pessoa ou, em equipe, a da equipe, como no plano.
- "Não iniciado": nenhuma seção gravada. A primeira gravação cria o documento.
- A gravação é por seção e informa a versão lida. Se um colega mudou a mesma seção, a pessoa escolhe qual texto manter, como no plano.
- Completo é o documento com as seis seções preenchidas. O que falta aparece com um link para cada seção.
- Envio, pausa, parecer, reabertura e avisos seguem a entrega 3. O envio não pede escolha, porque só há um documento de cada tipo.

### 5.1 Equipe

| Momento | O que acontece |
|---|---|
| Criar a equipe ou entrar nela | O documento da pessoa vai para a equipe, se ela ainda não tem um daquele tipo |
| A equipe já tem um | O da pessoa fica guardado na conta dela, sem ser copiado. A confirmação diz isso pelo nome do documento |
| Sair da equipe | O que a pessoa trouxe ou deixou guardado volta como estava na entrada. O da equipe permanece nela |
| Desfazer a equipe | Quem trouxe o documento o recebe com o texto atual. O que nasceu na equipe fica com a representante. Se ela já tinha um guardado, vale o texto da equipe, e o anterior permanece no histórico do banco |

### 5.2 Próximo passo e mapa

**Próximo passo, na ordem:** o parecer com o prazo mais próximo; um documento em preenchimento; um documento não iniciado; e, sem nada disso, a primeira fase aberta que depende do CriarCE. Em empate, vale a ordem Plano de Negócios, Documento de Requisitos e Levantamento Técnico. "Meus documentos" usa a mesma ordem na fala do Ivo.

A fase 5 passa a abrir o Documento de Requisitos. O Levantamento Técnico aparece no próximo passo pelo nome, sem fase.

## 6. A Lista de Compras

### 6.1 Campos

| Campo | Quem preenche | Regra |
|---|---|---|
| Item | Mentor | Obrigatório, até 120 caracteres |
| Quantidade | Mentor | Número inteiro, de 1 a 9.999 |
| Link ou modelo | Mentor | Opcional, até 300 caracteres |
| Ofertas | IA, revisadas pelo mentor | Até três: loja, produto anunciado, preço em reais, link e data da pesquisa |

A lista tem de 1 a 50 itens.

### 6.2 Pesquisa de preços

1. O mentor escolhe "Pesquisar preços com IA". A tela pesquisa um item por vez, na ordem, e mostra o andamento. Ele pode parar, e cada item também tem a sua própria ação.
2. Só seguem para a OpenAI o nome do item e o link ou modelo. O link vai sem a parte depois de "?". Quantidade, startup, mentor e documentos nunca são enviados. A ocultação de dados pessoais do assistente também vale aqui.
3. O servidor aceita uma oferta quando o link é `https`, está entre os endereços que a pesquisa consultou, e o preço é maior que zero. As demais são descartadas.
4. Cada item mostra as ofertas ou "Não encontramos preços para este item." A falha da pesquisa tem outra mensagem e outra tentativa.
5. O mentor pode retirar uma oferta. Mudar o item, o link ou o modelo apaga as ofertas dele, que podem ser pesquisadas de novo.
6. Junto das ofertas, para o mentor e para a startup: "Preços encontrados pela IA em 26 de dezembro de 2026. Confira no site antes de comprar." Cada oferta mostra a loja e o endereço, com link que abre em outra aba.

**O que o servidor não garante:** que o preço lido pela IA seja o que o site mostra naquele momento. Por isso há a revisão do mentor, a data e o link.

**Limite e custo:** até 60 pesquisas por hora por mentor, à parte das sugestões. Cada item custa cerca de US$ 0,01 de pesquisa, mais o texto processado pelo modelo.

**Sem a IA:** a ação não aparece, e a lista segue com item, quantidade e link.

### 6.3 Envio e histórico

- A lista em edição é salva enquanto o mentor escreve. A startup vê só "Aguardando o mentor", sem os itens nem a quantidade deles.
- O envio pede confirmação com o nome da startup. Exige vínculo ativo, e não exige que a equipe esteja completa.
- Cada envio guarda os itens, as ofertas, a autoria e a data, e não muda depois.
- "Atualizar lista" parte do último envio. O novo aparece primeiro para a startup, e os anteriores ficam em "Listas anteriores", com data e autoria.
- Com o fim do vínculo, os envios permanecem para a startup, e o próximo mentor os lê. Ao desfazer a equipe, eles ficam guardados com ela, como os pareceres, e a confirmação diz isso.

## 7. Telas

Os desenhos entram no design system antes do código (#146).

| Tela | O que muda |
|---|---|
| Meus documentos (`/planos`) | Passa a mostrar os quatro documentos. A lista aparece como "Aguardando o mentor", sem botão, ou "Recebida", com a data e "Ver lista" |
| Preenchimento (`/documentos/requisitos` e `/documentos/levantamento`) | A tela do protótipo, com "(i)" em cada seção, salvamento automático, sugestão da IA, dica do Ivo e pausa |
| Envio e parecer dos dois documentos | As telas da entrega 3, com o nome de cada documento |
| PDF (`/documentos/[tipo]/relatorio`) | Capa com o nome do documento e da startup, seções com as quebras de linha e rodapé próprio. Sem o Ivo |
| Lista recebida (`/documentos/lista`) | Nova. Itens, ofertas e "Listas anteriores", só para leitura |
| Montar a lista (`/mentor/[startup]/lista`) | Nova. Itens, pesquisa, revisão e envio. Sem o Ivo |
| Startups e Avaliações, do mentor | Mostram os três documentos da startup. Cada startup ganha "Montar lista" ou "Atualizar lista" |
| Mapa (`/jornada`) | Próximo passo com os três documentos, e a fase 5 ligada ao Documento de Requisitos |
| 13 telas do Plano de Negócios | Dica do Ivo (seção 8) |
| Criar equipe, convite e desfazer equipe | Dizem o que acontece com documentos repetidos e com a lista |

## 8. A dica do Ivo

- **Texto:** a finalidade da orientação "(i)" da seção, seguida de "Se preferir, peça uma sugestão da IA e revise antes de aplicar." Onde a IA não existe ou está indisponível, o final é "O ícone (i) traz um exemplo."
- **Lugar:** no fim da primeira seção sem resposta. No plano, uma seção está sem resposta quando todos os seus campos são iguais aos do plano novo.
- **Movimento:** muda de seção só quando a pessoa sai do campo. Não desloca o campo em edição nem interrompe o leitor de tela.
- **Quando não aparece:** com tudo respondido, durante a pausa, na impressão, em mensagens de erro e nas telas de leitura.

## 9. Dados e rotas

Migrações só com acréscimos, sem conversão do que já existe.

| Onde | Conteúdo |
|---|---|
| `entities.entity_registry` e `entity_versions` | Ganham os tipos `requisitos` e `levantamento`. Com uma chave fixa por tipo, o índice que já existe garante um só ativo por conta |
| `entities.lista_rascunhos` | Uma linha por equipe: versão, data e envelope com os itens. As políticas do banco exigem o vínculo ativo do mentor, e o papel usado pela startup não a lê |
| `entities.lista_envios` | Só de inclusão: equipe, mentor, data e envelope com os itens e a autoria |

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/documentos` | Startup | Já existe. Passa a trazer os três documentos e a situação da lista |
| `GET /api/documentos/{tipo}` | Startup | Seções e versão. `requisitos` e `levantamento` |
| `PATCH /api/documentos/{tipo}/secoes/{secao}` | Startup | Grava uma seção |
| `POST /api/documentos/{tipo}/sugestoes` | Startup | Sugestão da IA para uma seção |
| `POST /api/documentos/{tipo}/envio` e `GET .../pareceres` | Startup | Já existem. Aceitam os três tipos. Nos dois novos, o envio leva só a versão lida |
| `GET /api/documentos/lista` | Startup | Envios, do mais novo ao mais antigo |
| `GET` e `PUT /api/mentor/startups/{id}/lista` | Mentor | Lê o rascunho e os envios; grava o rascunho |
| `POST /api/mentor/startups/{id}/lista/envios` | Mentor | Envia o rascunho na versão lida |
| `POST /api/mentor/startups/{id}/lista/precos` | Mentor | Pesquisa um item. Não grava nada |

- Gravações e envios exigem `Idempotency-Key`. Uma versão antiga recebe 409 com `erro` e `motivo`.
- O servidor confere tipo de conta e vínculo a cada pedido, com as recusas da entrega 2.
- As ofertas gravadas são as que o servidor devolveu: a pesquisa entrega cada oferta assinada, e o rascunho recusa uma sem assinatura válida. Assim, um preço alterado na tela não passa por resultado da IA.
- O aviso usa a fila da entrega 3, com um evento próprio. **Assunto:** "Há uma lista de compras nova na Jornada Hard". **Corpo:** link para Meus documentos, sem itens, mentor ou startup.
- As regras de tamanho e formato valem iguais em Zod e Pydantic, com casos gerados por `scripts/gerar-paridade.ts`.

## 10. Restrições

- Valem a seção 9 da especificação geral, a seção 10 da entrega 3 e os requisitos RNF01 a RNF15.
- Nenhuma dependência nova, em npm ou Python, e nenhum container novo.
- Textos, itens, ofertas, nomes e e-mails nunca vão para log, auditoria ou fila.
- Nenhuma chamada à OpenAI ou ao Resend ocorre com uma conexão do banco presa.
- O conteúdo de sites é tratado como dado. Ele nunca muda a instrução ao modelo, e a tela mostra só os campos previstos, como texto.
- Testes simulam a OpenAI e o Resend, com dados fictícios. O protótipo não faz pedidos à API e mostra ofertas de exemplo, identificadas como fictícias.

## 11. Critérios de aceite

1. A pessoa preenche os dois documentos, com "(i)", salvamento automático e sugestão da IA revisada antes de aplicar (E10.1, E5.2 a E5.5, RF32).
2. Duas pessoas da equipe leem o mesmo documento. Na mesma seção, ninguém perde texto sem escolher (E6.2, E6.4).
3. Ao entrar em uma equipe que já tem o documento, a pessoa é avisada antes, o dela fica guardado e volta na saída (D4).
4. Falha de rede e sessão expirada mantêm o que foi digitado (RNF06).
5. Os dois documentos percorrem envio, pausa, ajustes, novo envio, aceite e reabertura, com as regras da entrega 3 (E7, E8, M3).
6. O aceite do Documento de Requisitos conclui a fase 5 e dá o selo. O do Levantamento Técnico não muda o mapa (D3, E9.1).
7. O próximo passo e a fala do Ivo seguem a ordem da seção 5.2 com os três documentos (E4.3, E9.2).
8. Cada documento gera PDF com capa e rodapé próprios, sem o Ivo. O PDF do plano não muda (E10.2, E13.5, RF33).
9. O mentor monta, salva, envia e atualiza a lista. A startup vê "Aguardando o mentor" sem itens e, depois, "Recebida", com os envios anteriores (E11, M5, RF76 a RF79, D2).
10. A pesquisa mostra até três ofertas com loja, preço, link e data. Uma oferta com link fora dos endereços consultados, sem `https` ou sem preço válido nunca aparece (D1, D5).
11. Só o nome do item e o link ou modelo chegam ao modelo simulado, e uma oferta alterada na tela é recusada pelo servidor (RF37, RNF11).
12. Sem a IA, com limite atingido ou com falha na pesquisa, o mentor recebe a explicação e envia a lista assim mesmo (RNF15).
13. Nada vai à OpenAI sem o novo consentimento, que pode ser retirado (RF36, D7).
14. Outra equipe, conta de startup na área do mentor e mentor sem vínculo não leem documentos, PDF, rascunho nem envios. Uma consulta direta ao banco com o papel da startup não devolve o rascunho (C2.2, RNF08).
15. Cada pessoa da equipe recebe um só aviso por lista enviada, sem itens. A falha do Resend não desfaz o envio (RNF14).
16. Cada uma das 13 telas do plano mostra no máximo uma dica, com as regras da seção 8 (E5.1, RF46).
17. As telas novas funcionam por teclado, nos dois temas e em 360, 768, 1024 e 1440 px, e o protótipo percorre os quatro documentos sem pedidos à API (RNF02, RNF05, RF90).
18. Depois do percurso, a busca em registros, auditoria, fila e e-mail simulado não encontra trecho de documento, item ou oferta (RNF11).

## 12. Ordem de construção

| Parte | Conteúdo | Tickets |
|---|---|---|
| 0. Design system | Histórias, requisitos, blueprint e desenhos da lista, da pesquisa e do PDF | 145 e 146 |
| 1. Guardar e preencher | Os dois documentos no servidor e nas telas, com a equipe | 147 e 148 |
| 2. IA, avaliação e PDF | Sugestões, envio, parecer, fase 5 e exportação | 149 a 151 |
| 3. Dica do Ivo no plano | As 13 telas | 162 |
| 4. Lista de Compras | Teste da pesquisa com a chave real, servidor, telas, preços e validação da entrega | 152 a 154 e um ticket novo, para a pesquisa de preços |

Cada parte tem o seu PR, e a `main` funciona ao fim de cada uma. Na parte 1, os dois documentos aparecem sem a ação de enviar.

**Passagem entre entregas.** O usuário conferiu a entrega 3 nos próprios containers em 26/12/2026 e pediu o início desta. Continuam pendentes a validação do CriarCE para as entregas 2 e 3 e o teste de um e-mail real.

## 13. Em aberto, sem impedir esta entrega

- Domínio de envio de e-mails. Sem ele, o aviso da lista não sai, e a tela não o promete.
- Aviso ao mentor sobre documento recebido.
- Lista oficial de entregáveis por fase.

## 14. Diferenças em relação aos tickets

- **#145:** a lista traz preços, que a recomendação deixava de fora, e o reenvio mantém o histórico, em vez de substituir.
- **#147:** os documentos usam a guarda do plano, sem tabela nova.
- **#149 e #152:** a IA passa a atender também o mentor, só para a pesquisa de preços.
- **#162:** a fala usa a finalidade da orientação, em vez de um texto novo por seção. A tela "Parecer do consultor" não existe mais desde a entrega 3.

## 15. Orientações das doze seções

A finalidade é o texto que o protótipo já mostra. "Como" e "exemplo" são propostas para revisão do CriarCE. Os exemplos são fictícios.

### Documento de Requisitos

| Seção | Finalidade | Como | Exemplo |
|---|---|---|---|
| Objetivos | Diga o que o projeto quer alcançar e para quem. | Escreva de um a três objetivos. Em cada um, diga quem se beneficia e como o resultado será medido. | Avisar pequenos fruticultores da hora de irrigar e reduzir em 20% o uso de água em uma safra. |
| Requisitos | Liste o que o produto precisa fazer e em quais condições. | Um requisito por linha. Comece pelo que é indispensável e inclua condições de uso, como local, energia e conexão. | Medir a umidade do solo a cada 30 minutos. Funcionar 30 dias com bateria. Resistir à chuva. |
| Entregas | Descreva o que será entregue ao fim do projeto. | Liste itens que possam ser mostrados ou testados, e não atividades. | Protótipo com dois sensores, painel no celular e guia de instalação. |
| Escopo negativo | Registre o que fica fora do projeto. | Pense no que alguém poderia esperar e que não será feito agora. | Ficam fora o acionamento automático da bomba e a previsão do tempo. |
| Tarefas | Liste os principais passos até a entrega. | Coloque os passos em ordem, com o prazo previsto de cada um. Prefira funções a nomes de pessoas. | Semana 1: escolher os componentes. Semanas 2 e 3: montar e programar. Semana 4: testar em campo. |
| Aprovação | Explique como saber que o projeto atendeu ao esperado. | Descreva o teste, a medida que precisa ser alcançada e quem confirma o resultado. | O protótipo mede por 15 dias em um pomar, com diferença de até 5% de um medidor de referência. |

### Levantamento Técnico

| Seção | Finalidade | Como | Exemplo |
|---|---|---|---|
| Contexto | Descreva a situação de hoje e quem convive com ela. | Conte como o problema é resolvido agora e o que isso custa em tempo, dinheiro ou qualidade. | Hoje, o produtor decide a irrigação pelo toque no solo, uma vez ao dia, e costuma irrigar além do necessário. |
| Abordagens | Compare os caminhos técnicos considerados. | Descreva dois ou três caminhos, com a vantagem e o limite de cada um, e indique o preferido. | Sensor capacitivo: barato e durável, exige calibração. Sensor resistivo: mais simples, porém oxida. |
| Dados | Liste os dados que o produto coleta ou usa. | Para cada dado, informe a unidade, a frequência e onde ele fica guardado. Indique se algum identifica pessoas. | Umidade em %, a cada 30 minutos, guardada no aparelho e enviada uma vez por dia. |
| Sugestões | Indique por onde começar. | Escolha o menor teste que responde à maior dúvida e diga o que ele precisa mostrar. | Comparar dois sensores no mesmo vaso por uma semana antes de projetar a placa. |
| Pontos de atenção | Registre riscos e cuidados. | Para cada risco, escreva como percebê-lo cedo e o que fazer. | A leitura muda com o tipo de solo. Calibrar em três solos antes do teste em campo. |
| O que pesquisar | Anote as dúvidas que ainda faltam responder. | Escreva em forma de pergunta e indique onde procurar a resposta. | Qual sensor resiste a adubo líquido? Consultar as fichas técnicas dos fabricantes. |
