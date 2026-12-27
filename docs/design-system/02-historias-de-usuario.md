# Histórias de usuário

Cada história tem um código, a entrega em que chega e critérios que permitem conferir se ela está pronta. As letras indicam o papel: **E** para empreendedor, **M** para mentor, **C** para CriarCE e **V** para quem visita o protótipo. Os critérios são numerados: E1.2 é o segundo critério da história E1, e é assim que o levantamento de requisitos os cita.

| Código | História | Tela | Entrega |
|---|---|---|---|
| E1 | Entrar e ser recebido | TelaBoasVindas | 1 |
| E2 | Escolher a trilha | TelaTrilha | 1 |
| E3 | Conhecer o mapa da jornada | TelaMapa | 1 |
| E4 | Encontrar meus documentos | TelaDocumentos | 1 |
| E5 | Preencher com ajuda da IA | TelaPreenchimento | 1, no Plano de Negócios; dica do Ivo na 4 |
| E6 | Trabalhar em equipe | TelaEquipe | 2 |
| E7 | Enviar um documento ao mentor | TelaEnvio | 3 |
| E8 | Receber o parecer e ajustar | TelaAjustes e TelaAceito | 3 |
| E9 | Acompanhar o avanço | TelaMapa e Selo | 3 |
| E10 | Preencher requisitos e levantamento | TelaPreenchimento e RelatorioDocumento | 4 |
| E11 | Receber a lista de compras | TelaDocumentos e TelaListaCompras | 4 |
| E12 | Responder perguntas da minha trilha | TelaPreenchimento | 5 |
| E13 | Contar com o Ivo na jornada | Todas as telas com o Ivo | 1 a 4 |
| E14 | Usar o plano no novo desenho | TelaPreenchimento, TelaMarketing, TelaCustos, Abas, PainelOrientacao, Tabela, Grafico e CartaoIndicador | 6 |
| M1 | Entrar como mentor | AcessoMentor | 2 |
| M2 | Ver as startups que acompanho | TelaStartupsMentor | 2 |
| M3 | Avaliar um documento | TelaAvaliacoes e FormularioParecer | 3 |
| M4 | Acompanhar prazos | TelaAvaliacoes | 3 |
| M5 | Enviar a lista de compras | TelaMontarLista | 4 |
| C1 | Convidar um mentor | TelaAdministracao | 2 |
| C2 | Vincular mentor e startup | TelaAdministracao | 2 |
| C3 | Registrar a conclusão de uma fase | TelaAdministracao | 3 |
| V1 | Conhecer o protótipo | UsuariosTeste | P, protótipo |

## Empreendedor

### E1. Entrar e ser recebido

Como empreendedor, quero ser recebido e informar meus dados iniciais, para começar a jornada com o app adaptado à minha startup.

1. Dado um primeiro acesso, quando entro, então o Ivo Criativo se apresenta, pergunta meu nome, e vejo o passo 1 de 2.
2. Dado que preenchi meu nome, quando avanço no formulário, então o Ivo passa a me chamar pelo nome.
3. Dado que falta um campo obrigatório, quando continuo, então o erro aparece junto do campo e diz como resolver.
4. Dado o formulário, quando o leio, então encontro a finalidade dos dados e a confirmação de 18 anos ou mais.
5. Dado que a gravação falha, quando a mensagem aparece, então tudo o que digitei permanece na tela.
6. Dado que já tenho planos no app, quando entro, então posso ir a "Meus documentos" sem preencher as boas-vindas.

### E2. Escolher a trilha

Como empreendedor, quero escolher o momento da minha startup, para seguir a trilha que combina com ela.

1. Dadas as duas opções, quando as comparo, então ambas têm o mesmo peso visual e a mesma quantidade de itens, e o Ivo aponta para o conjunto.
2. Dada a primeira visita, quando vejo as opções, então nenhuma está marcada.
3. Dado que escolhi uma trilha, quando volto à tela, então ela aparece com a etiqueta "Trilha atual".
4. Dado que troco de trilha, quando confirmo, então nenhuma resposta anterior é perdida.

### E3. Conhecer o mapa da jornada

Como empreendedor, quero ver as 11 fases em um só lugar, para entender o caminho até o DemoDay.

1. Dado que concluí as boas-vindas e a trilha, quando entro, então chego direto ao mapa.
2. Dado que abro o mapa, quando leio a fala do Ivo, então encontro uma sugestão de por onde começar.
3. Dada uma fase ligada ao plano, quando a abro, então chego ao documento correspondente.
4. Dado o mapa, quando preciso mudar algo, então encontro "Editar perfil" e "Trocar trilha".
5. Dada a primeira entrega, quando vejo o mapa, então nenhuma fase aparece como atual, concluída ou bloqueada, e a fala do Ivo não menciona avanço.

### E4. Encontrar meus documentos

Como empreendedor, quero reunir meus documentos em um só lugar, para saber o que preencher e o que já está pronto.

1. Dado que estou em qualquer tela da jornada, quando uso a barra superior, então encontro "Jornada" e "Meus documentos".
2. Dado que ainda não criei nenhum plano, quando abro "Meus documentos", então vejo uma explicação curta e a ação para começar.
3. Dados vários documentos, quando abro a tela, então o Ivo indica o primeiro, nesta ordem: parecer com prazo, em preenchimento e não iniciado (entrega 3).
4. Dada a primeira entrega, quando abro "Meus documentos", então vejo só o Plano de Negócios.

### E5. Preencher com ajuda da IA

Como empreendedor, quero receber sugestões em cada seção, para avançar mesmo quando não sei como responder.

1. Dada a seção em que estou, quando a abro, então o Ivo oferece uma dica curta, no máximo uma por tela (entrega 4).
2. Dada uma sugestão, quando a recebo, então ela aparece identificada como da IA.
3. Dada uma seção, quando peço ajuda, então recebo uma sugestão que posso revisar antes de aplicar.
4. Dado que não aplico a sugestão, quando fecho a revisão, então minhas respostas permanecem iguais.
5. Dado que a IA está indisponível, quando peço ajuda, então vejo um aviso e continuo preenchendo por conta própria.

### E6. Trabalhar em equipe

Como empreendedor, quero incluir as pessoas da minha startup, para construirmos os documentos juntos.

1. Dada uma startup, quando a equipe se forma, então ela tem no mínimo duas pessoas, como pede o edital.
2. Dado que faço parte da equipe, quando entro, então vejo a mesma jornada e os mesmos documentos dos colegas.
3. Dado que crio a equipe ou aceito um convite, quando vou confirmar, então vejo antes quais dos meus documentos os colegas passarão a ver.
4. Dado que um colega já mudou a seção que edito, quando minha gravação chega, então meu texto permanece na tela e escolho qual manter.
5. Dado que saio da equipe, quando volto à minha conta, então encontro os documentos que trouxe, como estavam no dia da entrada.
6. Dado que represento a equipe, quando abro a tela dela, então convido colegas, encerro participações e posso passar essa função.
7. Dado que a equipe já tem um Documento de Requisitos ou um Levantamento Técnico, quando vou entrar com o meu, então sou avisado antes, e o meu fica guardado e volta se eu sair (entrega 4).

### E7. Enviar um documento ao mentor

Como empreendedor, quero enviar um documento para avaliação, para receber orientação e concluir a etapa.

1. Dado um documento completo, quando peço o envio, então vejo quem vai avaliar, o aviso de que a edição ficará pausada e, se o envio de e-mails estiver configurado, o de que receberei um aviso.
2. Dado que falta alguma seção, quando peço o envio, então vejo quais são, com um link para cada uma.
3. Dado que ainda quero revisar, quando escolho "Continuar editando", então volto ao documento sem enviar.
4. Dado que confirmei, quando o envio termina, então o documento mostra "Em avaliação", fica só para leitura, e o Ivo sugere seguir em outro documento.
5. Dado que o envio falha, quando a mensagem aparece, então o documento continua "Em preenchimento" e editável.
6. Dado que falta a equipe, a segunda pessoa, o mentor ou a função de representante, quando abro o envio, então leio o motivo e o próximo passo.
7. Dado que tenho mais de um plano, quando envio pela primeira vez, então escolho qual segue na jornada, e a tela avisa que a escolha é definitiva.
8. Dado que um colega envia o documento enquanto escrevo, quando minha gravação chega, então o que digitei continua à vista, e posso copiar.

### E8. Receber o parecer e ajustar

Como empreendedor, quero ler o parecer do mentor, para saber se o documento foi aceito ou o que ajustar e até quando.

1. Dado um parecer novo, quando ele é enviado e o envio de e-mails está configurado, então cada pessoa da equipe recebe um aviso, sem o conteúdo do parecer.
2. Dado "Ajustes solicitados", quando abro o parecer, então vejo a orientação, o prazo por extenso e a ação "Fazer ajustes".
3. Dado que faço os ajustes, quando envio de novo, então o documento volta para "Em avaliação".
4. Dado um parecer, quando o abro, então o texto do mentor aparece completo, e a fala do Ivo não o resume nem interpreta.
5. Dado "Aceito", quando abro o parecer, então o Ivo celebra, e posso voltar à jornada ou ver o documento, só para leitura.
6. Dado mais de um parecer, quando consulto o histórico, então vejo todos, com autoria e data.
7. Dado um prazo vencido, quando abro o documento, então leio a data e continuo podendo ajustar e enviar.
8. Dado um plano com a antiga avaliação do consultor, quando gero o relatório, então ela continua lá, só para leitura, e as telas do plano não têm mais esses campos.

### E9. Acompanhar o avanço

Como empreendedor, quero ver meu avanço, para manter o ritmo e saber qual é o próximo passo.

1. Dado um documento aceito, quando volto ao mapa, então a fase correspondente reflete essa conclusão.
2. Dado um prazo aberto, quando entro na jornada, então ele aparece junto do próximo passo.
3. Dado um selo conquistado, quando o vejo, então o texto explica qual conquista ele representa.
4. Dado o mapa, quando o abro, então encontro um só próximo passo no alto, e nenhuma fase está bloqueada.

### E10. Preencher requisitos e levantamento

Como empreendedor, quero preencher o Documento de Requisitos e o Levantamento Técnico no app, para registrar o que o produto precisa fazer e as abordagens consideradas.

1. Dado cada documento, quando o abro, então encontro seções com orientação "(i)" e ajuda da IA, como no plano.
2. Dado um documento preenchido, quando o exporto, então recebo um PDF com a identidade do CriarCE.
3. Dado o Documento de Requisitos aceito, quando volto ao mapa, então a fase 5 está concluída. O aceite do Levantamento Técnico não muda as fases.

### E11. Receber a lista de compras

Como empreendedor, quero receber a lista de compras do mentor, para adquirir os componentes certos para o protótipo.

1. Dado que o mentor ainda não enviou, quando abro "Meus documentos", então a lista mostra "Aguardando o mentor", sem botão.
2. Dado que a lista chegou, quando a abro, então consulto os itens só para leitura.
3. Dado que o mentor atualizou a lista, quando a abro, então vejo primeiro a mais recente, e as anteriores continuam disponíveis, com autoria e data.
4. Dado um item com preços, quando o consulto, então vejo até três ofertas, com loja, preço, link com o endereço à vista e data da pesquisa, e o pedido de conferir no site.
5. Dada uma lista enviada e o envio de e-mails configurado, quando ela chega, então cada pessoa da equipe recebe um aviso, sem os itens.

### E12. Responder perguntas da minha trilha

Como empreendedor, quero responder perguntas próprias do momento da minha startup, para tratar do que importa agora.

1. Dada a trilha Ideação e Desenvolvimento, quando preencho, então as perguntas tratam de problema, solução e protótipo.
2. Dada a trilha Operação e Tração, quando preencho, então as perguntas tratam de clientes, receita e escala.

### E13. Contar com o Ivo na jornada

Como empreendedor, quero ter um guia que me acompanhe, para saber sempre qual é o próximo passo.

1. Dada uma tela com o Ivo, quando a abro, então vejo uma pose e uma fala de até três frases, que aponta o próximo passo.
2. Dado que informei meu nome, quando o Ivo fala comigo, então ele pode usá-lo.
3. Dado que uso o celular, quando abro a tela, então o Ivo aparece menor, ao lado da fala e antes do conteúdo principal.
4. Dado que uso leitor de tela, quando a fala muda enquanto digito, então minha digitação não é interrompida.
5. Dada uma mensagem de erro ou um relatório em PDF, quando o vejo, então o Ivo não aparece.

### E14. Usar o plano no novo desenho

Como empreendedor, quero que o Plano de Negócios siga o mesmo desenho da jornada, para reconhecer cada tela e continuar de onde parei.

1. Dadas as telas do plano, quando as abro a partir de "Meus documentos", então barra, títulos, campos, cartões e botões seguem o mesmo desenho das telas da jornada.
2. Dado um plano já preenchido, quando o abro no novo desenho, então respostas, cálculos e salvamento automático continuam iguais.
3. Dada uma tabela ou um gráfico, quando uso o celular, o teclado ou um leitor de tela, então consigo ler todos os valores.
4. Dado o relatório em PDF, quando o gero, então ele mantém o visual atual.

## Mentor

### M1. Entrar como mentor

Como mentor, quero um acesso próprio, para chegar direto às avaliações.

1. Dado um convite do CriarCE, quando o aceito, então minha conta de mentor é criada.
2. Dado que entro pelo acesso do mentor, quando a conta é confirmada, então chego a "Avaliações".
3. Dada uma conta de startup, quando ela tenta o acesso do mentor, então não recebe acesso à área de avaliação.

### M2. Ver as startups que acompanho

Como mentor, quero ver só as startups vinculadas a mim, para concentrar meu trabalho nelas.

1. Dada uma startup sem vínculo comigo, quando tento abri-la, então o acesso é negado.
2. Dado um documento em preenchimento, quando vejo a startup, então enxergo a situação, mas não o conteúdo.

### M3. Avaliar um documento

Como mentor, quero registrar um parecer, para comunicar à startup o resultado, a orientação e o prazo.

1. Dado um documento em avaliação, quando o abro, então leio o conteúdo sem poder alterá-lo.
2. Dado "Ajustes solicitados", quando tento enviar sem prazo, então o formulário pede a data.
3. Dado qualquer resultado, quando tento enviar sem orientação, então o formulário pede o texto.
4. Dada a área do mentor, quando avalio, então o Ivo não aparece, e o parecer leva meu nome e a data.
5. Dado que enviei o parecer, quando preciso corrigi-lo, então registro um novo, e o anterior permanece no histórico.
6. Dado um documento aceito, quando registro um parecer de ajustes, então a edição reabre, e a fase e o selo deixam de constar até o novo aceite.
7. Dado que a startup ainda faz os ajustes, quando corrijo o parecer, então posso mudar a orientação e o prazo, mas não aceitar o documento.
8. Dado um parecer que ainda não enviei, quando vou a outra tela e volto, então encontro o que escrevi, e sou avisado antes de fechar a página ou sair da conta.

### M4. Acompanhar prazos

Como mentor, quero ver os prazos que defini, para apoiar cada startup no momento certo.

1. Dadas várias startups, quando abro "Avaliações", então os documentos que aguardam meu parecer vêm primeiro.
2. Dado um prazo definido, quando vejo a startup, então a data aparece junto do documento.

### M5. Enviar a lista de compras

Como mentor, quero montar e enviar a lista de compras, para que a startup saiba o que adquirir.

1. Dada uma startup vinculada, quando envio a lista, então ela aparece como "Recebida" em "Meus documentos" da startup.
2. Dado que ainda não enviei, quando a startup consulta, então os itens não ficam visíveis.
3. Dado um item, quando pesquiso preços, então recebo até três ofertas de lojas diferentes, da mais barata à mais cara, com loja, preço, link e data. O link leva à página do produto na loja ou, sem ela, à do Google.
4. Dada uma oferta que não serve, quando a retiro, então ela não segue para a startup. Loja e preço nunca são digitados.
5. Dado que mudo o item, as especificações ou o link, quando a mudança é salva, então as ofertas daquele item saem, e posso pesquisar de novo.
6. Dada a pesquisa sem resultado ou indisponível, quando leio o aviso, então entendo o motivo e posso enviar a lista sem preços.
7. Dada qualquer alteração, quando abro o histórico, então vejo quem mudou, quando, o valor anterior e o novo.
8. Dado que ainda não autorizei a pesquisa, quando a peço, então leio o que é enviado à OpenAI e ao Serper antes de decidir.

## CriarCE

### C1. Convidar um mentor

Como equipe do CriarCE, quero convidar mentores, para que só pessoas autorizadas avaliem as startups.

1. Dado um e-mail, quando envio o convite, então só essa pessoa pode criar a conta de mentor.
2. Dado que alguém deixa a mentoria, quando encerro o acesso, então os pareceres já enviados permanecem.
3. Dado um convite vencido, usado ou cancelado, quando a pessoa o abre, então recebe uma explicação e o próximo passo.

### C2. Vincular mentor e startup

Como equipe do CriarCE, quero vincular cada mentor às suas startups, para organizar o acompanhamento.

1. Dado um vínculo criado, quando o mentor entra, então a startup aparece na lista dele.
2. Dado um vínculo encerrado, quando o mentor entra, então ele não vê mais os documentos dessa startup.
3. Dada uma startup que já tem mentor, quando quero trocar, então encerro o vínculo atual antes de criar outro.

### C3. Registrar a conclusão de uma fase

Como equipe do CriarCE, quero registrar a conclusão das fases sem documento, para que o mapa da startup mostre o que ela já cumpriu.

1. Dada uma startup, quando registro a conclusão de uma fase, então confirmo antes o nome da startup e o da fase, e o mapa dela passa a mostrar "Concluída".
2. Dada uma conclusão registrada, quando a desfaço, então a fase volta a ficar em aberto, e o registro anterior permanece, com autoria e data.
3. Dada uma fase ligada a um documento, quando a vejo, então leio que ela é concluída pelo aceite, sem ação para registrar.

## Visitante

### V1. Conhecer o protótipo

Como visitante, quero percorrer o app com um usuário de teste, para avaliar a proposta antes das entregas.

1. Dada a entrada do protótipo, quando a abro, então vejo os usuários de teste com nome, papel e o que cada um mostra, e entro sem digitar e-mail ou senha.
2. Dado que escolhi um usuário, quando entro, então chego à etapa em que ele está, e a mentora chega a "Avaliações".
3. Dado que enviei um documento como startup, quando entro como mentora no mesmo navegador, então posso avaliá-lo, e o parecer aparece para a startup.
4. Dada qualquer tela, quando a abro, então vejo a identificação "Protótipo com dados fictícios".
5. Dado que escolhi "Recomeçar", quando confirmo, então os dados iniciais voltam.
6. Dada uma função que depende de servidor, como a IA ou o e-mail, quando a uso, então a tela informa que se trata de um exemplo.
7. Dado o app com servidor, quando abro a entrada, então os usuários de teste não aparecem.
8. Dado que escolho o usuário de teste do CriarCE, quando entro, então vejo a administração com convites e vínculos de exemplo.
9. Dada a mentora de teste, quando monto e envio uma lista, então ela aparece para a startup no mesmo navegador, com ofertas identificadas como exemplo (entrega 4).

## Critérios que valem para todas

- Funciona por teclado, com foco visível e leitor de tela.
- Cabe em 360 px, sem rolagem horizontal, com alvos de 44 px.
- Toda situação tem texto, sem depender só da cor.
- Toda gravação ou envio confirma o resultado ou explica o que fazer.
- A fala do Ivo é texto real, e a tela funciona sem a ilustração.
- Os textos seguem a voz do guia, em português do Brasil.
- Conteúdo de documentos e pareceres não aparece em e-mails nem em registros do sistema.

## Decisões em aberto

- Se outras fases passam a ser concluídas por um documento próprio, a partir da lista oficial de entregáveis do CriarCE.
- Se o mentor recebe um aviso quando um documento é enviado.
