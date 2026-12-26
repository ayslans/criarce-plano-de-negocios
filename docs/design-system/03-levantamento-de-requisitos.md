# Levantamento de requisitos

Este documento transforma as necessidades da Jornada Hard em funcionalidades e requisitos verificáveis. Ele parte do [blueprint](01-blueprint.md) e das [histórias de usuário](02-historias-de-usuario.md), e cada requisito indica de onde veio e em qual entrega chega.

São **18 funcionalidades**, **126 requisitos funcionais** e **15 não funcionais**, ligados a **23 histórias** e **111 critérios de aceitação**.

## 1. Alinhamento inicial do produto

**Qual problema o produto resolve?**
As startups de hardware do CriarCE percorrem 11 fases até o DemoDay e produzem vários documentos no caminho. A Jornada Hard reúne esse percurso em um só lugar, para que cada startup saiba o que fazer, como responder e o que o mentor espera.

**De que forma?**
- Um mapa das 11 fases, com um próximo passo sempre visível.
- Documentos preenchidos em tela, com orientação em cada seção e sugestões da IA sujeitas à revisão.
- Avaliação por um mentor, com orientação e prazo claros.
- O Ivo Criativo, que acompanha o empreendedor ao longo do caminho.

**Quem são os usuários?**
Empreendedores das startups selecionadas, mentores e equipe do CriarCE.

**Quais objetivos de negócio existem?**
- Apoiar as startups na conclusão dos documentos dentro do prazo.
- Dar a cada avaliação resultado, orientação, autoria e data.
- Acompanhar todas as startups pelo mesmo percurso, o do Edital 01/2025 da Secitece.

### Product Vision Board

| Visão | Público | Necessidades | Produto | Objetivos |
|---|---|---|---|---|
| Levar cada startup de hardware da ideia ao DemoDay com clareza sobre o próximo passo | Startups selecionadas, mentores e equipe do CriarCE | Saber por onde seguir, como responder e o que ajustar | Jornada com 11 fases, quatro documentos, ajuda da IA, parecer do mentor e um guia | Documentos concluídos no prazo e avaliações registradas |

## 2. Mapeamento dos usuários

### Segmentação dos públicos

| Perfil | Objetivo principal | Necessidades | Funcionalidades |
|---|---|---|---|
| Empreendedor | Concluir as fases e os documentos da jornada | Ver o próximo passo; receber ajuda para responder; entender o parecer e o prazo | F01 a F12, F15 e F18 |
| Mentor | Avaliar os documentos e orientar as startups | Encontrar o que aguarda parecer; ler sem alterar; registrar orientação e prazo; indicar o que comprar, com preços | F13, F14 e F15 |
| CriarCE | Organizar quem acompanha cada startup e registrar o avanço | Convidar mentores; criar e encerrar vínculos; registrar a conclusão das fases sem documento | F16 |

### Proto-personas

As proto-personas são hipóteses iniciais, com nomes fictícios. Elas ainda não foram validadas com usuários e podem mudar com a pesquisa.

| Pergunta | Marina Lopes, empreendedora | Helena Prado, mentora | Rafael Nunes, equipe do CriarCE |
|---|---|---|---|
| **Quem é?** | Fundadora de uma startup de hardware em fase de protótipo | Especialista em produto, acompanha mais de uma startup | Responsável por acompanhar o programa |
| **O que preocupa?** | Escrever documentos que nunca escreveu e perder prazos | Avaliar com critério e ser compreendida | Garantir que cada startup tenha acompanhamento |
| **Como prefere trabalhar?** | Passo a passo, com exemplos, no computador e no celular | Com o que precisa de atenção em primeiro lugar | Com uma visão simples de quem acompanha quem |
| **Qual problema o app resolve?** | Não saber por onde começar nem como responder | Receber documentos e responder por canais dispersos | Controlar convites e vínculos à parte |
| **O que o app pode oferecer?** | Mapa, orientação "(i)", sugestões da IA e o Ivo | Área própria, leitura estável e parecer estruturado | Convite por e-mail e vínculo entre mentor e startup |

## 3. Modelo conceitual

Os conceitos abaixo dão nome aos itens da interface. As ligações são sempre verbos.

| Conceito | Ligação | Conceito |
|---|---|---|
| Empreendedor | participa de | Startup |
| Startup | escolhe | Trilha |
| Startup | percorre | Jornada |
| Jornada | reúne | 11 fases |
| Fase | orienta | Documento |
| Empreendedor | preenche | Documento |
| IA | sugere respostas para | Seção do documento |
| Ivo Criativo | guia | Empreendedor |
| Startup | envia | Documento |
| Mentor | avalia | Documento |
| Mentor | registra | Parecer |
| Parecer | define | Resultado, orientação e prazo |
| Mentor | monta | Lista de Compras |
| Lista de Compras | reúne | Itens |
| IA | pesquisa | Ofertas para cada item |
| Alteração da lista | gera | Versão no histórico |
| CriarCE | convida | Mentor |
| CriarCE | vincula | Mentor e startup, um mentor por vez |
| CriarCE | registra | Conclusão das fases sem documento |
| Parecer de aceite | conclui | Fase ligada ao documento |
| Fase concluída | rende | Selo |
| Pessoa representante | convida | Colegas da equipe |

O percurso completo, com telas e bastidores, está no [blueprint](01-blueprint.md).

## 4. Catálogo de funcionalidades

| Código | Funcionalidade | Perfil | Requisitos |
|---|---|---|---|
| F01 | Acesso e conta | Empreendedor | RF01 a RF07 |
| F02 | Boas-vindas e perfil | Empreendedor | RF08 a RF14 |
| F03 | Trilha | Empreendedor | RF15 a RF18 |
| F04 | Mapa da jornada | Empreendedor | RF19 a RF22 |
| F05 | Meus documentos | Empreendedor | RF23 a RF27 |
| F06 | Preenchimento de documentos | Empreendedor | RF28 a RF35 |
| F07 | Sugestões da IA | Empreendedor | RF36 a RF41 |
| F08 | Guia Ivo Criativo | Empreendedor | RF42 a RF46 |
| F09 | Equipe da startup | Empreendedor | RF47, RF48, RF96 a RF99 e RF114 |
| F10 | Envio ao mentor | Empreendedor | RF49 a RF55 e RF103 a RF105 |
| F11 | Parecer na startup | Empreendedor | RF56 a RF61, RF106 e RF107 |
| F12 | Avanço na jornada | Empreendedor | RF62 a RF64, RF108 e RF115 |
| F13 | Área do mentor | Mentor | RF65 a RF70 |
| F14 | Avaliação e parecer | Mentor | RF71 a RF75, RF109, RF110 e RF113 |
| F15 | Lista de Compras | Mentor e empreendedor | RF76 a RF79 e RF116 a RF125 |
| F16 | Administração do CriarCE | CriarCE | RF80 a RF84, RF100, RF101, RF111 e RF112 |
| F17 | Protótipo navegável | Visitante | RF85 a RF91, RF102 e RF126 |
| F18 | Plano de Negócios no novo desenho | Empreendedor | RF92 a RF95 |

## 5. Requisitos funcionais

A coluna **Origem** cita o critério de aceitação que o requisito atende. "App atual" indica o que o app já oferecia antes da Jornada Hard. Na coluna **Entrega**, "Hoje" indica o que já funciona no Plano de Negócios, e "P" é o protótipo navegável, que antecipa, com dados fictícios, parte das entregas 1, 3 e 4.

| Entrega | Requisitos |
|---|---|
| Hoje | 15 |
| P | 7 |
| 1 | 24 |
| 2 | 18 |
| 3 | 36 |
| 4 | 20 |
| 5 | 2 |
| 6 | 4 |

### F01. Acesso e conta

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF01 | O sistema deve permitir a entrada com a conta Google, quando esse acesso estiver configurado. | App atual | Hoje |
| RF02 | O sistema deve permitir a entrada com e-mail e senha. | App atual | Hoje |
| RF03 | O sistema deve permitir a entrada com um código de 6 números, enviado por e-mail e válido por 10 minutos. | App atual | Hoje |
| RF04 | O sistema deve permitir criar ou trocar a senha depois de confirmar o e-mail pelo código. | App atual | Hoje |
| RF05 | O sistema deve permitir encerrar a sessão a qualquer momento. | App atual | Hoje |
| RF06 | O sistema deve levar a pessoa, depois da entrada, à etapa inicial que falta ou direto ao mapa. | E3.1 | 1 |
| RF07 | O sistema deve permitir o acesso a "Meus documentos" sem exigir as boas-vindas. | E1.6 | 1 |

### F02. Boas-vindas e perfil

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF08 | O sistema deve apresentar o Ivo Criativo no primeiro acesso e indicar o passo 1 de 2. | E1.1 | 1 |
| RF09 | O sistema deve solicitar nome, nome da startup, papel e cidade, com telefone opcional. | E1.1 | 1 |
| RF10 | O sistema deve usar o nome informado nas falas do Ivo. | E1.2, E13.2 | 1 |
| RF11 | O sistema deve indicar, junto de cada campo, o que falta e como resolver. | E1.3 | 1 |
| RF12 | O sistema deve exibir a finalidade dos dados e solicitar a confirmação de 18 anos ou mais. | E1.4 | 1 |
| RF13 | O sistema deve manter na tela tudo o que foi digitado quando a gravação falhar. | E1.5 | 1 |
| RF14 | O sistema deve permitir editar o perfil a partir do mapa. | E3.4 | 1 |

### F03. Trilha

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF15 | O sistema deve apresentar as trilhas Ideação e Desenvolvimento e Operação e Tração com o mesmo destaque. | E2.1 | 1 |
| RF16 | O sistema deve exibir as opções sem seleção prévia na primeira visita. | E2.2 | 1 |
| RF17 | O sistema deve identificar a escolha gravada com a etiqueta "Trilha atual". | E2.3 | 1 |
| RF18 | O sistema deve permitir trocar a trilha sem perder respostas. | E2.4, E3.4 | 1 |

### F04. Mapa da jornada

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF19 | O sistema deve exibir as 11 fases do edital em sequência numerada, com nome e resumo. | E3 | 1 |
| RF20 | O sistema deve sugerir um ponto de partida na fala do Ivo. | E3.2 | 1 |
| RF21 | O sistema deve levar cada fase ligada ao plano ao documento correspondente. | E3.3 | 1 |
| RF22 | O sistema deve apresentar o mapa sem indicar fase atual, concluída ou bloqueada, até que exista avaliação. | E3.5 | 1 |

### F05. Meus documentos

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF23 | O sistema deve oferecer "Jornada" e "Meus documentos" na barra superior de todas as telas da jornada. | E4.1 | 1 |
| RF24 | O sistema deve explicar o primeiro passo e oferecer a ação para começar, quando ainda não houver plano. | E4.2 | 1 |
| RF25 | O sistema deve listar só o Plano de Negócios na primeira entrega. | E4.4 | 1 |
| RF26 | O sistema deve exibir a situação de cada documento em texto. | E7.4 | 3 |
| RF27 | O sistema deve indicar o documento prioritário, nesta ordem: parecer com prazo, em preenchimento e não iniciado. | E4.3 | 3 |

### F06. Preenchimento de documentos

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF28 | O sistema deve salvar as respostas automaticamente. | App atual | Hoje |
| RF29 | O sistema deve oferecer orientação "(i)" em cada seção do Plano de Negócios. | App atual | Hoje |
| RF30 | O sistema deve refazer os cálculos financeiros do plano a cada edição. | App atual | Hoje |
| RF31 | O sistema deve gerar o relatório do plano para impressão ou PDF, com a lista do que falta preencher. | App atual | Hoje |
| RF32 | O sistema deve permitir preencher o Documento de Requisitos e o Levantamento Técnico por seções, com orientação "(i)" e ajuda da IA. | E10.1 | 4 |
| RF33 | O sistema deve exportar esses dois documentos em PDF, com a identidade do CriarCE. | E10.2 | 4 |
| RF34 | O sistema deve apresentar perguntas de problema, solução e protótipo na trilha Ideação e Desenvolvimento. | E12.1 | 5 |
| RF35 | O sistema deve apresentar perguntas de clientes, receita e escala na trilha Operação e Tração. | E12.2 | 5 |

### F07. Sugestões da IA

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF36 | O sistema deve solicitar autorização antes do primeiro envio de textos à IA e permitir retirá-la depois. | App atual | Hoje |
| RF37 | O sistema deve ocultar e-mails, telefones, CPF, CNPJ e valores em reais antes do envio à IA. | App atual | Hoje |
| RF38 | O sistema deve identificar todo texto sugerido como gerado por IA. | E5.2 | Hoje |
| RF39 | O sistema deve permitir revisar e editar cada sugestão antes de aplicar. | E5.3 | Hoje |
| RF40 | O sistema deve aplicar só o que a pessoa marcar, mantendo iguais as demais respostas. | E5.4 | Hoje |
| RF41 | O sistema deve avisar quando a IA estiver indisponível e manter o preenchimento manual. | E5.5 | Hoje |

### F08. Guia Ivo Criativo

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF42 | O sistema deve apresentar, nas telas com o Ivo, uma pose e uma fala fixa de até três frases, com o próximo passo. | E13.1 | 1 |
| RF43 | O sistema deve reduzir o Ivo no celular e posicioná-lo ao lado da fala, antes do conteúdo principal. | E13.3 | 1 |
| RF44 | O sistema deve atualizar a fala sem interromper quem digita com leitor de tela. | E13.4 | 1 |
| RF45 | O sistema deve manter o Ivo fora do convite, da área do mentor, da administração, dos relatórios em PDF e das mensagens de erro. | E13.5, M3.4 | 1 |
| RF46 | O sistema deve oferecer uma dica curta na seção em que a pessoa está, no máximo uma por tela. | E5.1 | 4 |

### F09. Equipe da startup

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF47 | O sistema deve permitir formar a equipe da startup, com no mínimo duas pessoas. | E6.1 | 2 |
| RF48 | O sistema deve dar às pessoas da equipe acesso à mesma jornada e aos mesmos documentos. | E6.2 | 2 |
| RF96 | O sistema deve listar, antes da confirmação, os documentos da pessoa que passam a ser vistos pelos colegas. | E6.3 | 2 |
| RF97 | O sistema deve recusar a gravação sobre um texto que um colega já mudou, manter o que a pessoa digitou e oferecer a escolha. | E6.4 | 2 |
| RF98 | O sistema deve devolver, a quem sai da equipe, os documentos que trouxe, no estado do dia da entrada, e manter os da equipe. | E6.5 | 2 |
| RF99 | O sistema deve permitir só à pessoa representante convidar colegas, encerrar participações e passar a função. | E6.6 | 2 |
| RF114 | O sistema deve avisar, antes da entrada na equipe, que ela já tem um documento do mesmo tipo, guardar o da pessoa na conta dela e devolvê-lo na saída. | E6.7 | 4 |

### F10. Envio ao mentor

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF49 | O sistema deve informar, antes da confirmação, quem avalia, a pausa na edição e, quando configurado, o aviso por e-mail. | E7.1 | 3 |
| RF50 | O sistema deve listar as seções que faltam, com um link para cada uma. | E7.2 | 3 |
| RF51 | O sistema deve permitir voltar à edição sem enviar. | E7.3 | 3 |
| RF52 | O sistema deve mudar a situação para "Em avaliação" e deixar o documento só para leitura depois do envio. | E7.4 | 3 |
| RF53 | O sistema deve sugerir, depois do envio, que a startup siga em outro documento. | E7.4 | 3 |
| RF54 | O sistema deve manter o documento "Em preenchimento" e editável quando o envio falhar. | E7.5 | 3 |
| RF55 | O sistema deve permitir um novo envio depois dos ajustes, com retorno a "Em avaliação". | E8.3 | 3 |
| RF103 | O sistema deve explicar por que o envio ainda não é possível e indicar o próximo passo, quando faltar equipe, segunda pessoa, mentor ou função de representante. | E7.6 | 3 |
| RF104 | O sistema deve permitir escolher, no primeiro envio, o plano que segue na jornada e manter essa escolha. | E7.7 | 3 |
| RF105 | O sistema deve manter à vista, para copiar, o texto que não foi gravado porque a edição ficou pausada. | E7.8 | 3 |

### F11. Parecer na startup

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF56 | O sistema deve avisar por e-mail cada pessoa da equipe de que há parecer novo, sem revelar o conteúdo, quando o envio estiver configurado. | E8.1 | 3 |
| RF57 | O sistema deve exibir, em "Ajustes solicitados", a orientação, o prazo por extenso e a ação "Fazer ajustes". | E8.2 | 3 |
| RF58 | O sistema deve exibir o texto do mentor completo, sem resumo nem interpretação do Ivo. | E8.4 | 3 |
| RF59 | O sistema deve celebrar o documento aceito e oferecer "Voltar à jornada" e "Ver documento". | E8.5 | 3 |
| RF60 | O sistema deve manter o documento aceito só para leitura. | E8.5 | 3 |
| RF61 | O sistema deve exibir o histórico de pareceres, com autoria e data. | E8.6 | 3 |
| RF106 | O sistema deve informar a data de um prazo vencido e manter abertos os ajustes e o envio. | E8.7 | 3 |
| RF107 | O sistema deve retirar das telas do plano a avaliação e o parecer do consultor e manter no relatório o que já foi preenchido. | E8.8 | 3 |

### F12. Avanço na jornada

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF62 | O sistema deve refletir no mapa a conclusão da fase cujo documento foi aceito. | E9.1 | 3 |
| RF63 | O sistema deve exibir o prazo aberto junto do próximo passo. | E9.2 | 3 |
| RF64 | O sistema deve explicar em texto a conquista que cada selo representa. | E9.3 | 3 |
| RF108 | O sistema deve indicar no mapa um só próximo passo, calculado dos documentos e dos prazos, sem bloquear fases. | E9.4 | 3 |
| RF115 | O sistema deve concluir a fase 5 com o aceite do Documento de Requisitos e manter as fases iguais no aceite do Levantamento Técnico. | E10.3 | 4 |

### F13. Área do mentor

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF65 | O sistema deve oferecer ao mentor uma entrada própria, que leva a "Avaliações". | M1.2 | 2 |
| RF66 | O sistema deve conferir o tipo de conta no servidor e negar a área de avaliação às contas de startup. | M1.3 | 2 |
| RF67 | O sistema deve exibir ao mentor só as startups vinculadas a ele. | M2.1, C2.1 | 2 |
| RF68 | O sistema deve informar ao mentor a situação do documento em preenchimento, sem exibir o conteúdo. | M2.2 | 2 |
| RF69 | O sistema deve listar primeiro os documentos que aguardam parecer. | M4.1 | 3 |
| RF70 | O sistema deve exibir, junto de cada documento, o prazo definido. | M4.2 | 3 |

### F14. Avaliação e parecer

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF71 | O sistema deve abrir ao mentor o documento em avaliação só para leitura. | M3.1 | 3 |
| RF72 | O sistema deve exigir a data do prazo quando o resultado for "Ajustes solicitados". | M3.2 | 3 |
| RF73 | O sistema deve exigir o texto de orientação em qualquer resultado. | M3.3 | 3 |
| RF74 | O sistema deve registrar o resultado, a autoria e a data de cada parecer. | M3.4 | 3 |
| RF75 | O sistema deve preservar o parecer enviado e registrar cada correção como um novo parecer. | M3.5 | 3 |
| RF109 | O sistema deve permitir ao mentor reabrir um documento aceito e retirar a conclusão da fase e o selo até o novo aceite. | M3.6 | 3 |
| RF110 | O sistema deve permitir ao mentor corrigir orientação e prazo durante os ajustes, com o aceite só depois do novo envio. | M3.7 | 3 |
| RF113 | O sistema deve manter o parecer ainda não enviado enquanto a página estiver aberta e avisar antes de descartá-lo. | M3.8 | 3 |

### F15. Lista de Compras

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF76 | O sistema deve permitir ao mentor montar e enviar a lista à startup vinculada. | M5.1 | 4 |
| RF77 | O sistema deve mostrar "Recebida" em "Meus documentos" depois do envio. | M5.1 | 4 |
| RF78 | O sistema deve mostrar "Aguardando o mentor", sem os itens, até o envio. | E11.1, M5.2 | 4 |
| RF79 | O sistema deve exibir a lista recebida só para leitura. | E11.2 | 4 |
| RF116 | O sistema deve pesquisar, a pedido do mentor, até três ofertas por item, de lojas diferentes, da mais barata à mais cara. | M5.3 | 4 |
| RF117 | O sistema deve copiar loja, produto, preço e link da fonte da pesquisa, sem alteração pela IA ou pela tela. O link é o da página do produto na loja e, sem ela, o da página do produto no Google. | M5.3, M5.4 | 4 |
| RF118 | O sistema deve permitir ao mentor retirar uma oferta antes do envio. | M5.4 | 4 |
| RF119 | O sistema deve retirar as ofertas de um item quando o nome, as especificações ou o link dele mudarem. | M5.5 | 4 |
| RF120 | O sistema deve explicar a falta de resultado ou a falha da pesquisa e permitir o envio da lista sem preços. | M5.6 | 4 |
| RF121 | O sistema deve guardar uma versão a cada alteração da lista e mostrar ao mentor o histórico, com autoria, data, valor anterior e novo. | M5.7 | 4 |
| RF122 | O sistema deve mostrar à startup a lista mais recente e as enviadas antes, com autoria e data. | E11.3 | 4 |
| RF123 | O sistema deve mostrar, junto de cada oferta, o link, com o endereço à vista, e a data da pesquisa, com o pedido de conferir no site. | E11.4 | 4 |
| RF124 | O sistema deve avisar por e-mail cada pessoa da equipe de que há lista nova, sem os itens, quando o envio estiver configurado. | E11.5 | 4 |
| RF125 | O sistema deve pedir a autorização do mentor antes da primeira pesquisa e enviar só os dados do item aos serviços de IA e de busca. | M5.8 | 4 |

### F16. Administração do CriarCE

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF80 | O sistema deve permitir convidar um mentor por e-mail. | C1.1 | 2 |
| RF81 | O sistema deve criar a conta de mentor só a partir de um convite aceito pela pessoa convidada. | M1.1, C1.1 | 2 |
| RF82 | O sistema deve permitir encerrar o acesso de um mentor e preservar os pareceres enviados. | C1.2 | 2 |
| RF83 | O sistema deve permitir criar e encerrar o vínculo entre mentor e startup. | C2.1, C2.2 | 2 |
| RF84 | O sistema deve retirar do mentor o acesso aos documentos quando o vínculo terminar. | C2.2 | 2 |
| RF100 | O sistema deve aceitar cada convite uma só vez, por 7 dias, e explicar o próximo passo quando ele não valer mais. | C1.3 | 2 |
| RF101 | O sistema deve manter no máximo um mentor ativo por startup. | C2.3 | 2 |
| RF111 | O sistema deve permitir à equipe do CriarCE registrar, depois de confirmação, a conclusão das fases sem documento. | C3.1, C3.3 | 3 |
| RF112 | O sistema deve permitir desfazer uma conclusão e preservar o registro, com autoria e data. | C3.2 | 3 |

### F17. Protótipo navegável

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF85 | O sistema deve apresentar, na entrada do protótipo, os usuários de teste com nome, papel e o que cada um mostra, e entrar sem e-mail ou senha. | V1.1 | P |
| RF86 | O sistema deve levar cada usuário de teste à etapa em que ele está, e a mentora, a "Avaliações". | V1.2 | P |
| RF87 | O sistema deve compartilhar, no mesmo navegador, envios e pareceres entre os usuários de teste. | V1.3 | P |
| RF88 | O sistema deve identificar todas as telas com "Protótipo com dados fictícios". | V1.4 | P |
| RF89 | O sistema deve restaurar os dados iniciais, depois de confirmação, com a ação "Recomeçar". | V1.5 | P |
| RF90 | O sistema deve informar, em cada função que depende de servidor, que se trata de um exemplo. | V1.6 | P |
| RF91 | O sistema deve manter os usuários de teste fora do app com servidor. | V1.7 | P |
| RF102 | O sistema deve mostrar, com dados fictícios, a administração do CriarCE a um usuário de teste próprio. | V1.8 | 2 |
| RF126 | O sistema deve permitir, no protótipo, montar, enviar e receber a Lista de Compras com ofertas identificadas como exemplo. | V1.9 | 4 |

### F18. Plano de Negócios no novo desenho

| Código | Requisito | Origem | Entrega |
|---|---|---|---|
| RF92 | O sistema deve apresentar as telas do Plano de Negócios com os mesmos componentes das telas da jornada. | E14.1 | 6 |
| RF93 | O sistema deve preservar respostas, cálculos e salvamento automático na passagem para o novo desenho. | E14.2 | 6 |
| RF94 | O sistema deve permitir ler todos os valores de tabelas e gráficos do plano no celular, por teclado e por leitor de tela. | E14.3 | 6 |
| RF95 | O sistema deve manter o visual atual do relatório em PDF. | E14.4 | 6 |

## 6. Requisitos não funcionais

Valem para todas as funcionalidades e entregas.

| Código | Categoria | Requisito |
|---|---|---|
| RNF01 | Acessibilidade | Atender ao contraste WCAG AA: 4,5:1 em textos e 3:1 em contornos de componentes. |
| RNF02 | Acessibilidade | Permitir o uso completo por teclado, com foco visível, e por leitor de tela. |
| RNF03 | Acessibilidade | Expressar toda situação em texto, além da cor, e funcionar sem a ilustração do Ivo. |
| RNF04 | Acessibilidade | Desligar os movimentos quando a pessoa preferir movimento reduzido. |
| RNF05 | Usabilidade | Funcionar em 360, 768, 1024 e 1440 px, sem rolagem horizontal, com alvos de 44 px. |
| RNF06 | Usabilidade | Confirmar toda gravação ou envio, ou explicar o que fazer quando houver falha. |
| RNF07 | Usabilidade | Seguir a voz e as cores deste design system, em português do Brasil, nos temas claro e escuro. |
| RNF08 | Segurança | Isolar os dados por conta no banco e conferir a permissão no servidor a cada pedido. |
| RNF09 | Segurança | Guardar cifrados os planos, o perfil, a trilha, os demais documentos e a Lista de Compras. |
| RNF10 | Segurança | Validar os dados na tela e no servidor, com as mesmas regras. |
| RNF11 | Privacidade | Manter o conteúdo de documentos, pareceres, sugestões e listas fora de e-mails e registros do sistema. |
| RNF12 | Privacidade | Manter perfil e trilha fora do que é enviado à IA. |
| RNF13 | Privacidade | Pedir só os dados necessários, sem CPF, RG, CNPJ, raça, gênero ou data de nascimento nas boas-vindas. |
| RNF14 | Confiabilidade | Produzir o mesmo resultado quando um pedido de gravação for repetido. |
| RNF15 | Confiabilidade | Manter as demais funções disponíveis quando a IA ou a pesquisa de preços estiver fora do ar. |

## 7. Histórias de usuário e requisitos

| História | Perfil | Descrição | Requisitos |
|---|---|---|---|
| E1. Entrar e ser recebido | Empreendedor | Como empreendedor, quero ser recebido e informar meus dados iniciais, para começar a jornada com o app adaptado à minha startup. | RF07, RF08, RF09, RF10, RF11, RF12, RF13 |
| E2. Escolher a trilha | Empreendedor | Como empreendedor, quero escolher o momento da minha startup, para seguir a trilha que combina com ela. | RF15, RF16, RF17, RF18 |
| E3. Conhecer o mapa da jornada | Empreendedor | Como empreendedor, quero ver as 11 fases em um só lugar, para entender o caminho até o DemoDay. | RF06, RF14, RF18, RF19, RF20, RF21, RF22 |
| E4. Encontrar meus documentos | Empreendedor | Como empreendedor, quero reunir meus documentos em um só lugar, para saber o que preencher e o que já está pronto. | RF23, RF24, RF25, RF27 |
| E5. Preencher com ajuda da IA | Empreendedor | Como empreendedor, quero receber sugestões em cada seção, para avançar mesmo quando não sei como responder. | RF38, RF39, RF40, RF41, RF46 |
| E6. Trabalhar em equipe | Empreendedor | Como empreendedor, quero incluir as pessoas da minha startup, para construirmos os documentos juntos. | RF47, RF48, RF96, RF97, RF98, RF99, RF114 |
| E7. Enviar um documento ao mentor | Empreendedor | Como empreendedor, quero enviar um documento para avaliação, para receber orientação e concluir a etapa. | RF26, RF49, RF50, RF51, RF52, RF53, RF54, RF103, RF104, RF105 |
| E8. Receber o parecer e ajustar | Empreendedor | Como empreendedor, quero ler o parecer do mentor, para saber se o documento foi aceito ou o que ajustar e até quando. | RF55, RF56, RF57, RF58, RF59, RF60, RF61, RF106, RF107 |
| E9. Acompanhar o avanço | Empreendedor | Como empreendedor, quero ver meu avanço, para manter o ritmo e saber qual é o próximo passo. | RF62, RF63, RF64, RF108 |
| E10. Preencher requisitos e levantamento | Empreendedor | Como empreendedor, quero preencher o Documento de Requisitos e o Levantamento Técnico no app, para registrar o que o produto precisa fazer e as abordagens consideradas. | RF32, RF33, RF115 |
| E11. Receber a lista de compras | Empreendedor | Como empreendedor, quero receber a lista de compras do mentor, para adquirir os componentes certos para o protótipo. | RF78, RF79, RF122, RF123, RF124 |
| E12. Responder perguntas da minha trilha | Empreendedor | Como empreendedor, quero responder perguntas próprias do momento da minha startup, para tratar do que importa agora. | RF34, RF35 |
| E13. Contar com o Ivo na jornada | Empreendedor | Como empreendedor, quero ter um guia que me acompanhe, para saber sempre qual é o próximo passo. | RF10, RF42, RF43, RF44, RF45 |
| E14. Usar o plano no novo desenho | Empreendedor | Como empreendedor, quero que o Plano de Negócios siga o mesmo desenho da jornada, para reconhecer cada tela e continuar de onde parei. | RF92, RF93, RF94, RF95 |
| M1. Entrar como mentor | Mentor | Como mentor, quero um acesso próprio, para chegar direto às avaliações. | RF65, RF66, RF81 |
| M2. Ver as startups que acompanho | Mentor | Como mentor, quero ver só as startups vinculadas a mim, para concentrar meu trabalho nelas. | RF67, RF68 |
| M3. Avaliar um documento | Mentor | Como mentor, quero registrar um parecer, para comunicar à startup o resultado, a orientação e o prazo. | RF45, RF71, RF72, RF73, RF74, RF75, RF109, RF110, RF113 |
| M4. Acompanhar prazos | Mentor | Como mentor, quero ver os prazos que defini, para apoiar cada startup no momento certo. | RF69, RF70 |
| M5. Enviar a lista de compras | Mentor | Como mentor, quero montar e enviar a lista de compras, para que a startup saiba o que adquirir. | RF76, RF77, RF78, RF116, RF117, RF118, RF119, RF120, RF121, RF125 |
| C1. Convidar um mentor | CriarCE | Como equipe do CriarCE, quero convidar mentores, para que só pessoas autorizadas avaliem as startups. | RF80, RF81, RF82, RF100 |
| C2. Vincular mentor e startup | CriarCE | Como equipe do CriarCE, quero vincular cada mentor às suas startups, para organizar o acompanhamento. | RF67, RF83, RF84, RF101 |
| C3. Registrar a conclusão de uma fase | CriarCE | Como equipe do CriarCE, quero registrar a conclusão das fases sem documento, para que o mapa da startup mostre o que ela já cumpriu. | RF111, RF112 |
| V1. Conhecer o protótipo | Visitante | Como visitante, quero percorrer o app com um usuário de teste, para avaliar a proposta antes das entregas. | RF85, RF86, RF87, RF88, RF89, RF90, RF91, RF102, RF126 |

## 8. Critérios de aceitação

Os 111 critérios estão numerados em [Histórias de usuário](02-historias-de-usuario.md), junto de cada história. Todos têm ao menos um requisito correspondente neste documento. Uma história está concluída quando todos os seus critérios são atendidos.

## 9. Decisões em aberto

As decisões listadas nas histórias também afetam estes requisitos. Somam-se a elas:

- Metas de tempo de resposta e de disponibilidade, ainda sem valor definido.
- Validação das proto-personas com startups, mentores e equipe do CriarCE.
