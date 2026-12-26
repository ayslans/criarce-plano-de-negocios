# Jornada Hard: novos documentos e Lista de Compras

Quarta entrega da evolução do app. Situação: aprovada pelo usuário em 26/12/2026. Complementa a [especificação geral](2026-12-24-jornada-hard-design.md), seção 2.1, e a da [entrega 3](2026-12-24-envio-parecer-e-avanco.md). Tickets: [#144](https://github.com/ayslans/criarce-plano-de-negocios/issues/144) a [#154](https://github.com/ayslans/criarce-plano-de-negocios/issues/154) e [#162](https://github.com/ayslans/criarce-plano-de-negocios/issues/162).

## 1. Intenção

A startup já envia o Plano de Negócios e recebe o parecer. Faltam os outros três documentos da jornada: dois que ela escreve, e um que ela recebe do mentor. Com eles, a startup registra o que o produto precisa fazer, compara os caminhos técnicos e sabe o que comprar para montar o protótipo.

**Quem usa:** a equipe da startup e o mentor vinculado.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- A startup preenche o Documento de Requisitos e o Levantamento Técnico, com orientação "(i)", dica do Ivo e sugestão da IA (E10.1, E5.1, RF32, RF46).
- Os dois percorrem o ciclo de envio e parecer da entrega 3, sem regras novas, e geram PDF (E10.2, RF33).
- O mentor monta e envia a Lista de Compras. A IA pesquisa preços e lojas para cada item, com o Serper, e o mentor revisa antes de enviar (M5, RF76, RF77).
- Toda alteração da lista fica versionada no banco e forma um histórico.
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

O usuário escolheu D1 a D4 e D15 a D17 em 26/12/2026. As demais são propostas deste documento.

| Nº | Assunto | Escolha | Motivo |
|---|---|---|---|
| D1 | Itens da Lista de Compras | **O mentor informa item, quantidade e link. A IA acrescenta os três principais preços e onde comprar.** Proposta: um campo opcional de especificações, para a pesquisa ser precisa | Escolha do usuário, com um acréscimo |
| D2 | Correção da lista enviada | **Novo envio, com histórico visível** para a startup | Escolha do usuário |
| D3 | Aceite do Levantamento Técnico | **Não conclui nenhuma fase.** O do Documento de Requisitos conclui a fase 5 | Escolha do usuário |
| D4 | Documento repetido na entrada em uma equipe | **Vale o da equipe.** O da pessoa fica guardado na conta dela e volta se ela sair. A tela avisa antes | Escolha do usuário |
| D5 | O que são "os três principais preços" | Até três ofertas de lojas diferentes que vendem no Brasil, da mais barata à mais cara. Se a pesquisa achar menos, mostra menos | Mais claro do que preencher com resultados fracos |
| D6 | Revisão dos preços | Os preços vão direto para o banco, no rascunho da lista. O mentor confere e pode retirar uma oferta antes de enviar à startup | Mantém a regra de que o texto da IA só entra depois da revisão |
| D7 | Consentimento | Novo texto e nova versão. Para a startup, cita os três documentos. Para o mentor, trata da pesquisa de preços e cita a OpenAI e o Serper | Quem já aceitou decide de novo sobre o uso ampliado |
| D8 | O que a IA recebe nos documentos | A seção pedida, o resumo do negócio e o setor. Vêm do plano da jornada ou, antes do primeiro envio, do plano alterado por último | É o que já vai hoje no plano |
| D9 | "Tarefas" e "Aprovação" | Também têm sugestão da IA, com o aviso de evitar nomes de pessoas | O conteúdo é técnico |
| D10 | Tamanho | Um texto por seção, até 10.000 caracteres | Folga para um documento real, e proteção do servidor |
| D11 | Quando exportar o PDF | Em qualquer situação. O que falta aparece só na tela | Igual ao plano |
| D12 | Aviso da lista | E-mail para cada pessoa da equipe, sem os itens, na mesma fila dos pareceres | O blueprint diz "Recebe o aviso", e a fila já existe |
| D13 | Rascunho da lista | Fica no servidor, visível só ao mentor vinculado. Se o vínculo muda, o próximo mentor continua dele | Montar a lista leva tempo, e a startup não recomeça |
| D14 | Dica do Ivo | Uma por tela, no fim da primeira seção sem resposta, com a finalidade que a orientação "(i)" já traz | Um só texto para manter |
| D15 | Fonte dos preços | **API do Serper (serper.dev)** | Escolha do usuário |
| D16 | Forma da pesquisa | **Duas camadas de JSON canônico.** A primeira reúne o que foi informado e os campos que facilitam a busca. A segunda traz os preços e vai para o banco | Escolha do usuário |
| D17 | Histórico da lista | **Toda alteração cria uma versão no banco**, com autoria, data e o que mudou | Escolha do usuário |
| D18 | Quem vê o histórico | O mentor vinculado vê todas as alterações. A startup vê as listas enviadas | A startup não vê a lista antes do envio |
| D19 | Para onde o link da oferta leva | **Direto na loja**, por uma busca a mais no Serper para cada oferta. Sem a página da loja, a do produto no Google | Escolha do usuário, depois do teste real |

**Alinhamento com o design system: Amplia, com uma exceção.** A pesquisa de preços com o Serper, o campo de especificações e o histórico de alterações são novos. O histórico da lista (D2 e D17) diverge da regra "Cada documento é único e não tem versões", que passa a valer só para os três documentos da startup. Tudo entra em regras, histórias, requisitos, blueprint e desenhos antes do código (seção 12, parte 0).

## 4. Abordagens

### 4.1 Onde guardar os dois documentos

| Opção | Resumo | Decisão |
|---|---|---|
| **Na guarda que o plano já usa** | Mesmas tabelas cifradas, versões e isolamento, com o tipo do documento | **Proposta**: envio, parecer, passagem e leitura do mentor já funcionam sobre ela |
| Uma tabela nova | Um documento por linha, com colunas próprias | Descartada: repetiria versões, cifra, isolamento e passagem |

### 4.2 De onde vêm os preços

| Opção | Resumo | Decisão |
|---|---|---|
| **API do Serper** | Pesquisa de produtos com resposta em JSON. A IA escolhe entre os resultados recebidos | **Escolha do usuário**: preço, loja e link vêm da pesquisa, e não do texto do modelo |
| Pesquisa na web da OpenAI | A mesma conta. O modelo lê as páginas e escreve os preços | Descartada: o preço dependeria da leitura do modelo |
| Perguntar ao modelo, sem pesquisa | Resposta imediata | Descartada: o modelo inventaria preços e links |

### 4.3 Como guardar a lista e o histórico

| Opção | Resumo | Decisão |
|---|---|---|
| **Uma tabela de versões, só de inclusão** | Cada alteração grava a lista completa. A atual é a última, e o envio é uma versão marcada | **Proposta**: o histórico não tem como divergir da lista |
| Rascunho, envios e registro de alterações separados | Três tabelas | Descartada: três lugares para manter iguais |

**Primeiro passo da parte 4:** um teste com cerca de dez componentes comuns e as chaves reais da OpenAI e do Serper, executado pelo usuário. Ele confirma o que as páginas públicas do Serper não informam:
- os nomes dos campos da resposta e o custo de cada consulta de produtos;
- se o link leva à loja ou a uma página intermediária do Google;
- se os produtos e preços conferem com os sites, para componentes vendidos no Brasil.

O resultado volta ao usuário antes da construção da tela. Se os links não levarem às lojas, ele decide como seguir.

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
| Especificações | Mentor | Opcional, até 500 caracteres. Exemplo: "Saída analógica, 3,3 V a 5 V" |
| Link ou modelo | Mentor | Opcional, até 300 caracteres |
| Ofertas | IA, revisadas pelo mentor | Até três: loja, produto anunciado, preço em reais, link e data da pesquisa |

A lista tem de 1 a 50 itens.

### 6.2 Pesquisa de preços em duas camadas

```
Mentor preenche → Camada 1: pedido.json → Serper → Camada 2: resultado.json → banco → revisão → envio
                  (IA completa a busca)            (IA escolhe as ofertas)
```

**Camada 1, o pedido.** O app reúne o que o mentor informou em `informado`. A IA preenche só `busca`, e nunca altera `informado`. O pedido é validado e gravado. Sem um pedido válido, a pesquisa não começa.

```json
{
  "versaoSchema": 1,
  "tipo": "pedido_de_pesquisa",
  "itemId": "7c1e...",
  "informado": {
    "item": "Sensor de umidade do solo",
    "quantidade": 4,
    "especificacoes": "Capacitivo, saída analógica, 3,3 V a 5 V",
    "referencia": "v1.2"
  },
  "busca": {
    "categoria": "Sensores",
    "atributos": ["capacitivo", "saída analógica", "3,3 V a 5 V"],
    "consultas": ["sensor umidade solo capacitivo v1.2", "sensor capacitivo umidade solo analógico"],
    "excluir": ["resistivo"]
  },
  "mercado": { "pais": "br", "idioma": "pt-br", "moeda": "BRL" }
}
```

**Camada 2, o resultado.** O servidor consulta o Serper com a primeira frase de `consultas`. A IA compara os resultados com o pedido e indica quais correspondem ao item. Com menos de três ofertas, o servidor usa a segunda frase. O novo JSON é validado e gravado no banco.

```json
{
  "versaoSchema": 1,
  "tipo": "resultado_da_pesquisa",
  "itemId": "7c1e...",
  "pedidoVersao": 7,
  "pesquisadoEm": "2026-12-26T14:30:00Z",
  "consultas": ["sensor umidade solo capacitivo v1.2"],
  "situacao": "encontrado",
  "ofertas": [
    {
      "loja": "Loja Exemplo",
      "produto": "Sensor capacitivo de umidade do solo v1.2",
      "precoCentavos": 1890,
      "moeda": "BRL",
      "link": "https://loja.example/sensor"
    }
  ]
}
```

**Regras**
1. A IA devolve só a posição de cada resultado escolhido. Loja, produto, preço e link são copiados da resposta do Serper pelo servidor. Assim, ela não tem como criar nem mudar um preço. **O link da oferta (D19):** no teste real, os links da pesquisa abriam o Google. Para cada oferta escolhida, o servidor faz uma busca comum no Serper com o produto e a loja. O link passa a ser o do resultado que está no site da loja e tem o nome mais próximo do produto. Sem um resultado assim, ou com a busca em falha, fica o link do Google.
2. O servidor descarta resultados sem link `https`, sem preço maior que zero, em outra moeda ou com valor de parcela. Fica uma oferta por loja, da mais barata à mais cara.
3. A tela pesquisa um item por vez, mostra o andamento e pode ser interrompida. Cada item também tem a sua própria ação.
4. Se a segunda camada falha, o pedido continua gravado, e a nova tentativa parte dele.
5. Mudar item, especificações, link ou modelo retira o pedido e as ofertas daquele item. Se a mudança ocorre durante a pesquisa, o resultado antigo não é gravado. Mudar a quantidade não afeta os preços.
6. O mentor pode retirar uma oferta ou pesquisar de novo. Ele não digita preços.
7. Sem ofertas, o item mostra "Não encontramos preços para este item." A falha da pesquisa tem outra mensagem e outra tentativa.
8. Junto das ofertas: "Preços pesquisados em 26 de dezembro de 2026, no Google, por meio do Serper, sem o frete. Confira no site antes de comprar." O link abre em outra aba, com o endereço no texto.

**O que sai do app**

| Destino | Recebe | Nunca recebe |
|---|---|---|
| OpenAI | Item, especificações, link ou modelo e, de cada resultado, a posição, o produto e a loja | Preços, quantidade, startup, mentor e documentos |
| Serper | A frase de busca, o país e o idioma e, de cada oferta escolhida, o nome do produto e da loja | Todo o resto |

O link vai sem a parte depois de "?". A ocultação de e-mails, telefones, documentos e valores vale antes dos dois envios. As páginas públicas do Serper não informam se as consultas ficam registradas, nem por quanto tempo.

**Limite e custo:** até 60 itens pesquisados por hora por mentor, à parte das sugestões. Cada item usa até duas pesquisas de preço, com 2 créditos cada, até três buscas da página da loja, com 1 crédito cada, e até três pedidos curtos à OpenAI. O Serper anuncia 2.500 consultas gratuitas e, depois, um pacote inicial de US$ 50 com 50 mil créditos, válidos por seis meses.

**Sem uma das chaves:** a pesquisa não aparece, e a lista segue com os campos do mentor.

### 6.3 Versões e histórico

- Toda gravação que muda a lista cria uma versão completa, numerada, com autoria, data e ação: itens alterados, pedido gerado, preços gravados, oferta retirada ou lista enviada. Gravar sem mudança não cria versão.
- Nenhuma versão é alterada ou apagada. A lista atual é a de maior número.
- A tela salva ao sair do campo, e não a cada letra.
- O mentor abre "Histórico de alterações" e vê, da mais nova à mais antiga, quem mudou, quando e o quê, com o valor anterior e o novo. Isso inclui a mudança de preço entre duas pesquisas. O texto é calculado da comparação entre versões.
- O histórico serve para consulta. Voltar a uma versão anterior não faz parte desta entrega.
- D17 trata da lista. O Documento de Requisitos e o Levantamento Técnico também guardam cada versão no banco, como o plano, sem uma tela para isso.

### 6.4 Envio

- Até o envio, a startup vê só "Aguardando o mentor", sem os itens nem a quantidade deles.
- O envio pede confirmação com o nome da startup. Exige vínculo ativo, e não exige que a equipe esteja completa.
- "Atualizar lista" parte da última versão. Enquanto o mentor trabalha, a startup continua a ver a última enviada.
- O novo envio aparece primeiro para a startup, e os anteriores ficam em "Listas anteriores", com data e autoria.
- Com o fim do vínculo, os envios permanecem para a startup, e o próximo mentor continua da última versão. Ao desfazer a equipe, tudo fica guardado com ela, como os pareceres, e a confirmação diz isso.

## 7. Telas

Os desenhos entram no design system antes do código (#146).

| Tela | O que muda |
|---|---|
| Meus documentos (`/planos`) | Passa a mostrar os quatro documentos. A lista aparece como "Aguardando o mentor", sem botão, ou "Recebida", com a data e "Ver lista" |
| Preenchimento (`/documentos/requisitos` e `/documentos/levantamento`) | A tela do protótipo, com "(i)" em cada seção, salvamento automático, sugestão da IA, dica do Ivo e pausa |
| Envio e parecer dos dois documentos | As telas da entrega 3, com o nome de cada documento |
| PDF (`/documentos/[tipo]/relatorio`) | Capa com o nome do documento e da startup, seções com as quebras de linha e rodapé próprio. Sem o Ivo |
| Lista recebida (`/documentos/lista`) | Nova. Itens, ofertas e "Listas anteriores", só para leitura |
| Montar a lista (`/mentor/[startup]/lista`) | Nova. Itens, pesquisa, revisão, envio e "Histórico de alterações". Sem o Ivo |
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
| `entities.lista_versoes` | Só de inclusão: equipe, número da versão, autoria, data, ação e envelope com a lista completa, incluindo os dois JSON de cada item. Uma linha por equipe e número. As políticas do banco mostram ao papel da startup só as versões enviadas, e ao do mentor exigem o vínculo ativo |

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/documentos` | Startup | Já existe. Passa a trazer os três documentos e a situação da lista |
| `GET /api/documentos/{tipo}` | Startup | Seções e versão. `requisitos` e `levantamento` |
| `PATCH /api/documentos/{tipo}/secoes/{secao}` | Startup | Grava uma seção |
| `POST /api/documentos/{tipo}/sugestoes` | Startup | Sugestão da IA para uma seção |
| `POST /api/documentos/{tipo}/envio` e `GET .../pareceres` | Startup | Já existem. Aceitam os três tipos. Nos dois novos, o envio leva só a versão lida |
| `GET /api/documentos/lista` | Startup | Envios, do mais novo ao mais antigo |
| `GET` e `PUT /api/mentor/startups/{id}/lista` | Mentor | Lê a lista atual; grava os campos do mentor |
| `GET /api/mentor/startups/{id}/lista/historico` | Mentor | Alterações, da mais nova à mais antiga, em páginas |
| `POST /api/mentor/startups/{id}/lista/itens/{item}/precos` | Mentor | Executa as duas camadas para um item e grava o resultado |
| `POST /api/mentor/startups/{id}/lista/envios` | Mentor | Envia a versão lida |

- Gravações e envios exigem `Idempotency-Key`. Uma versão antiga recebe 409 com `erro` e `motivo`.
- O servidor confere tipo de conta e vínculo a cada pedido, com as recusas da entrega 2.
- Os dois JSON têm um só esquema, em Pydantic, com `versaoSchema`. São gravados só pelo servidor: `PUT` aceita os campos do mentor e a retirada de ofertas, e recusa oferta ou preço enviado pela tela.
- Os JSON ficam cifrados com a chave da equipe, como os documentos. Por isso, o banco não permite consultar preços por SQL.
- A chave do Serper fica em `SERPER_API_KEY`, opcional, só no servidor.
- O aviso usa a fila da entrega 3, com um evento próprio. **Assunto:** "Há uma lista de compras nova na Jornada Hard". **Corpo:** link para Meus documentos, sem itens, mentor ou startup.
- As regras de tamanho e formato valem iguais em Zod e Pydantic, com casos gerados por `scripts/gerar-paridade.ts`.

## 10. Restrições

- Valem a seção 9 da especificação geral, a seção 10 da entrega 3 e os requisitos RNF01 a RNF15.
- Nenhuma dependência nova, em npm ou Python, e nenhum container novo. O Serper é o único serviço externo novo, chamado com a biblioteca HTTP que o servidor já usa.
- Textos, itens, ofertas, nomes e e-mails nunca vão para log, auditoria ou fila.
- Nenhuma chamada à OpenAI, ao Serper ou ao Resend ocorre com uma conexão do banco presa.
- Os resultados do Serper são tratados como dados. A resposta da IA só aceita posições da lista recebida, e a tela mostra só os campos previstos, como texto.
- Testes simulam a OpenAI, o Serper e o Resend, com dados fictícios. O protótipo não faz pedidos à API e mostra ofertas de exemplo, identificadas como fictícias.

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
10. A pesquisa mostra até três ofertas com loja, preço, link e data, idênticas à resposta simulada do Serper. Resultado sem `https`, sem preço válido ou em outra moeda nunca aparece (D1, D5, D15).
11. Cada item pesquisado tem no banco o pedido e o resultado, válidos nos seus esquemas. O que o mentor informou é igual antes e depois da IA (D16).
12. A OpenAI e o Serper simulados recebem só o que a seção 6.2 permite, e uma oferta enviada pela tela é recusada pelo servidor (RF37, RNF11).
13. Cada alteração cria uma versão, que não pode ser mudada nem apagada, e aparece no histórico com autoria, data, valor anterior e novo (D17).
14. Duas gravações simultâneas não perdem alteração: a segunda recebe o aviso de versão antiga. Repetir o mesmo pedido de preços não faz outra pesquisa.
15. Sem a IA, com limite atingido ou com falha na pesquisa, o mentor recebe a explicação e envia a lista assim mesmo (RNF15).
16. Nada vai à OpenAI ou ao Serper sem o novo consentimento, que pode ser retirado (RF36, D7).
17. Outra equipe, conta de startup na área do mentor e mentor sem vínculo não leem documentos, PDF, lista nem histórico. Uma consulta direta ao banco com o papel da startup devolve só versões enviadas (C2.2, RNF08).
18. Cada pessoa da equipe recebe um só aviso por lista enviada, sem itens. A falha do Resend não desfaz o envio (RNF14).
19. Cada uma das 13 telas do plano mostra no máximo uma dica, com as regras da seção 8 (E5.1, RF46).
20. As telas novas funcionam por teclado, nos dois temas e em 360, 768, 1024 e 1440 px, e o protótipo percorre os quatro documentos sem pedidos à API (RNF02, RNF05, RF90).
21. Depois do percurso, a busca em registros, auditoria, fila e e-mail simulado não encontra trecho de documento, item ou oferta (RNF11).

## 12. Ordem de construção

| Parte | Conteúdo | Tickets |
|---|---|---|
| 0. Design system | Histórias, requisitos, blueprint e desenhos da lista, da pesquisa e do PDF | 145 e 146 |
| 1. Guardar e preencher | Os dois documentos no servidor e nas telas, com a equipe | 147 e 148 |
| 2. IA, avaliação e PDF | Sugestões, envio, parecer, fase 5 e exportação | 149 a 151 |
| 3. Dica do Ivo no plano | As 13 telas | 162 |
| 4. Lista de Compras | Teste da pesquisa com as chaves reais, servidor, telas, preços e validação da entrega | 152 a 154 e um ticket novo, para a pesquisa de preços |

Cada parte tem o seu PR, e a `main` funciona ao fim de cada uma. Na parte 1, os dois documentos aparecem sem a ação de enviar.

**Passagem entre entregas.** O usuário conferiu a entrega 3 nos próprios containers em 26/12/2026 e pediu o início desta. Continuam pendentes a validação do CriarCE para as entregas 2 e 3 e o teste de um e-mail real.

## 13. Em aberto, sem impedir esta entrega

- Domínio de envio de e-mails. Sem ele, o aviso da lista não sai, e a tela não o promete.
- Conta e chave do Serper, criadas pelo usuário depois de ler os termos do serviço. Sem elas, a parte 4 segue com dados simulados, e a pesquisa não aparece na tela.
- Aviso ao mentor sobre documento recebido.
- Lista oficial de entregáveis por fase.

## 14. Diferenças em relação aos tickets

- **#145:** a lista traz preços, que a recomendação deixava de fora, e o reenvio mantém o histórico, em vez de substituir.
- **#147:** os documentos usam a guarda do plano, sem tabela nova.
- **#149 e #152:** a IA passa a atender também o mentor, só para a pesquisa de preços, com o Serper como fonte. A lista guarda todas as versões.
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
