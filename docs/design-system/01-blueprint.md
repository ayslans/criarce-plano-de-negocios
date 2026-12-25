# Blueprint

O blueprint mostra a Jornada Hard de ponta a ponta: o que cada pessoa faz, o que vê na tela e o que acontece nos bastidores. Cada coluna é uma etapa, e cada linha é uma camada do serviço.

## Quem participa

| Papel | O que busca | Onde atua |
|---|---|---|
| Empreendedor | Saber o próximo passo e concluir os documentos no prazo, em equipe | Jornada, Meus documentos e Equipe |
| Mentor | Avaliar cada documento e orientar a startup com clareza | Avaliações e Startups |
| CriarCE | Convidar mentores e vincular cada um às suas startups | Administração |
| Ivo Criativo | Guiar o empreendedor com uma fala curta em cada etapa | Telas da startup |
| Visitante | Percorrer a proposta com usuários de teste | Protótipo navegável |
| IA | Sugerir respostas por seção, sempre sujeitas à revisão da pessoa | Dentro dos documentos |

## Parte 1: entrada na jornada

| Camada | 1. Entrar | 2. Boas-vindas | 3. Trilha | 4. Mapa |
|---|---|---|---|---|
| **Empreendedor** | Acessa com Google ou e-mail | Informa nome, startup, papel e cidade | Escolhe o momento da startup | Conhece as 11 fases e escolhe por onde seguir |
| **Tela** | Entrada atual do app | TelaBoasVindas | TelaTrilha | TelaMapa |
| **Ivo Criativo** | Não aparece | Acenando, de corpo inteiro: apresenta-se e pergunta o nome | Apontando: mostra as opções, sem favorecer nenhuma | De frente: cumprimenta e sugere um ponto de partida |
| **O que a tela mostra** | Entrada da startup, com link para o acesso do mentor | Formulário com os dados iniciais, passo 1 de 2 | Duas opções com o mesmo peso, passo 2 de 2 | Startup e trilha, com links para editar e para a equipe, e as 11 fases numeradas |
| **Componentes** | Campo, Botao | Personagem, Campo, Passos | Personagem, CartaoEscolha, Passos | Personagem, CartaoFase, Etiqueta, BarraSuperior |
| **Bastidores** | Confere a identidade e o tipo de conta | Guarda o perfil cifrado | Guarda a trilha, que pode ser trocada depois | Lê o perfil e a trilha para montar o mapa |
| **Momento de cuidado** | A pessoa entra pela tela do outro papel | Receio de informar dados pessoais | Dúvida entre as duas opções | Excesso de informação de uma só vez |
| **Resposta do design** | Link visível entre as duas entradas | Finalidade dos dados escrita ao lado do formulário | Itens concretos em cada opção e aviso de que a troca é possível | Uma ação por cartão e resumo de uma frase |

## Parte 2: documentos e avaliação

| Camada | 5. Preencher | 6. Enviar | 7. Avaliar | 8. Receber o parecer |
|---|---|---|---|---|
| **Empreendedor** | Responde às seções e revisa as sugestões da IA | Confirma o envio ao mentor | Acompanha a situação do documento | Lê a orientação e faz os ajustes, ou segue adiante |
| **Mentor** | | Recebe o documento em Avaliações | Lê, decide, orienta e define o prazo | Acompanha a resposta da startup |
| **Tela** | TelaDocumentos e TelaPreenchimento | TelaEnvio | TelaAvaliacoes e FormularioParecer | TelaAjustes ou TelaAceito |
| **Ivo Criativo** | Apontando: indica qual documento vem primeiro. Pensando, em tamanho mini: dá uma dica na seção | De frente: confirma que tudo foi respondido | Não aparece | Pensando: acolhe os ajustes. Aprovando: celebra o aceite |
| **O que a tela mostra** | Meus documentos, seções e sugestões | Quem recebe, a pausa na edição e o aviso por e-mail | Documento para leitura e formulário de parecer | Resultado, orientação, prazo, autoria e data |
| **Componentes** | Personagem, CartaoDocumento, Campo | Personagem, Botao | BarraSuperior do mentor, FormularioParecer | Personagem, Parecer, Botao |
| **Situação do documento** | Em preenchimento | Em avaliação | Em avaliação | Ajustes solicitados ou Aceito |
| **Bastidores** | Salva as respostas e consulta a IA quando a pessoa pede | Pausa a edição e abre a leitura para o mentor | Registra o parecer, que não é editado depois | Reabre a edição ou conclui o documento, e avisa por e-mail |
| **Momento de cuidado** | Não saber o que escrever | Receio de enviar algo incompleto | Critérios diferentes entre avaliações | Receber um pedido de ajuste como reprovação |
| **Resposta do design** | Dica do Ivo, orientação "(i)" e sugestão da IA | Lista do que falta, com links, antes de confirmar | Resultado e orientação sempre obrigatórios | Fala acolhedora, texto completo do mentor e prazo por extenso |

## Equipe e acompanhamento

Chega na entrega 2. Prepara a etapa 6, porque o envio precisa de uma equipe com duas pessoas e de um mentor vinculado.

| Camada | Formar a equipe | Convidar o mentor | Vincular | Encerrar |
|---|---|---|---|---|
| **Quem age** | Empreendedor que representa a startup | CriarCE | CriarCE | CriarCE, representante ou a própria pessoa |
| **O que faz** | Cria a equipe e convida colegas | Envia o convite por e-mail | Escolhe o mentor da startup, um por vez | Termina uma participação, um vínculo ou um acesso |
| **Tela** | TelaEquipe e, no aceite, AcessoMentor | TelaAdministracao e, no aceite, AcessoMentor | TelaAdministracao e, para o mentor, TelaStartupsMentor | TelaEquipe ou TelaAdministracao |
| **Ivo Criativo** | De frente, só antes de criar a equipe: apresenta a tela e sugere convidar colegas | Não aparece | Não aparece | Não aparece |
| **O que a tela mostra** | Pessoas, convites e "Equipe em formação" até a segunda pessoa | Convites e a situação de cada um | Startups, cada uma com o mentor atual | Confirmação com o efeito da ação |
| **Bastidores** | Copia os documentos para a conta da equipe e guarda os originais | Guarda só o hash do convite, que vale 7 dias e uma vez | Libera ao mentor a situação dos documentos | Vale no pedido seguinte, e nenhum registro é apagado |
| **Momento de cuidado** | Receio de perder os próprios documentos | Convite aberto com outro e-mail | Startup que ainda não criou a equipe | Encerrar por engano |
| **Resposta do design** | Lista do que será partilhado, antes de confirmar | Explicação e opção de trocar de conta, sem mostrar o endereço convidado | Texto que explica por que ela não aparece | Confirmação antes de agir |

- **Todos editam, e uma pessoa representa.** Só a representante convida, encerra participações e, na entrega 3, envia. Ela pode passar a função a um colega.
- **Texto de colega.** Se a mesma seção mudou enquanto a pessoa escrevia, nada é substituído sem escolha.
- **Quem sai** volta aos documentos que trouxe. O que foi escrito em conjunto fica com a equipe.

## Regras do Ivo nas telas

1. **Uma presença por tela.** Uma pose e uma fala de até três frases, que aponta o próximo passo.
2. **Fala fixa.** Cada tela tem a sua. Ela usa o nome da pessoa e dados do app, como o prazo, e não é um chat.
3. **O parecer é do mentor.** O Ivo não resume nem interpreta o que o mentor escreveu.
4. **A sugestão é da IA.** O Ivo mostra o botão "Sugerir com IA", e o texto sugerido continua identificado como da IA.
5. **Sem promessa de avanço.** Até a entrega 3, a fala do mapa não menciona fase atual nem concluída.
6. **Celebração reservada.** A pose "aprovando" aparece só no documento aceito.
7. **Onde não aparece.** Equipe já criada, convite, área do mentor, administração, relatórios em PDF e mensagens de erro.

### O que ele diz primeiro em "Meus documentos"

| Ordem | Quando há | A fala leva a |
|---|---|---|
| 1 | Parecer com prazo | Ver parecer |
| 2 | Documento em preenchimento | Continuar |
| 3 | Documento não iniciado | Começar |

## A Lista de Compras segue o caminho inverso

| Camada | Preparar | Enviar | Receber |
|---|---|---|---|
| **Mentor** | Reúne os componentes que a startup precisa adquirir | Envia a lista | Acompanha o recebimento |
| **Empreendedor** | Vê "Aguardando o mentor" | Recebe o aviso | Consulta a lista, só para leitura |
| **Componentes** | Tela do mentor, ainda sem desenho | CartaoDocumento | CartaoDocumento |

## O ciclo de um documento

1. **Não iniciado:** a startup ainda não começou.
2. **Em preenchimento:** a startup escreve e revisa.
3. **Em avaliação:** a edição fica pausada e o mentor avalia.
4. **Ajustes solicitados:** a edição reabre, com orientação e prazo. A situação continua assim durante a edição, e o documento volta ao passo 3 depois do novo envio.
5. **Aceito:** o documento fica concluído e só para leitura.

Cada documento é único e não tem versões. Os pareceres anteriores continuam no histórico.

## Protótipo navegável

O protótipo antecipa o percurso com dados fictícios, no GitHub Pages, para que a equipe avalie a proposta antes das entregas. Ele é o próprio app, sem servidor.

| Camada | 1. Escolher | 2. Percorrer | 3. Trocar de papel | 4. Recomeçar |
|---|---|---|---|---|
| **Visitante** | Escolhe um usuário de teste | Segue a jornada como aquela pessoa | Sai e entra como outra pessoa | Volta aos dados iniciais |
| **Tela** | UsuariosTeste | Telas das etapas 2 a 8 | UsuariosTeste | Qualquer tela |
| **Bastidores** | Abre a sessão no navegador, sem senha | Guarda tudo no navegador | Mantém os mesmos dados para os quatro usuários | Apaga só os dados do protótipo |
| **Momento de cuidado** | Confundir o protótipo com o app oficial | Esperar resposta real da IA ou um e-mail | Perder o que preencheu | Apagar sem querer |
| **Resposta do design** | Faixa "Protótipo com dados fictícios" | Aviso de que se trata de um exemplo | Envio e parecer visíveis entre os papéis | Confirmação antes de recomeçar |

| Usuário de teste | Papel | Percurso |
|---|---|---|
| Marina Lopes, da Horta Viva | Empreendedora | Primeiro acesso: boas-vindas, trilha, mapa e primeiro documento |
| Caio Torres, da Maré Clara | Empreendedor | Jornada em andamento: parecer com prazo, documento em avaliação e novo envio |
| Helena Prado | Mentora | Avaliações: leitura dos documentos de Marina e Caio e parecer. Startups: só as vinculadas (entrega 2) |
| Rafael Nunes | Equipe do CriarCE | Administração: convites de mentores e vínculos com as startups (entrega 2) |

**O que o protótipo mostra:** etapas 1 a 8, com o Plano de Negócios, o Documento de Requisitos e o Levantamento Técnico. A Lista de Compras aparece como "Aguardando o mentor".

**O que fica para as entregas:** contas reais, equipe e administração do CriarCE, que entram no protótipo com a entrega 2, envio da Lista de Compras, selos, IA e e-mails de verdade.

## Quando cada parte chega

| Entrega | Etapas do blueprint |
|---|---|
| P | Protótipo navegável: etapas 1 a 8 com usuários de teste e dados fictícios |
| 1 | Etapas 1 a 4, com o Ivo em boas-vindas, trilha e mapa, e Meus documentos com o Plano de Negócios |
| 2 | Equipes, com o Ivo antes de criar a equipe, acesso do mentor e vínculo com as startups |
| 3 | Etapas 6 a 8, com o Ivo em documentos, envio e parecer, situação das fases, missões e selos |
| 4 | Documento de Requisitos, Levantamento Técnico, Lista de Compras e a dica do Ivo no preenchimento, inclusive nas telas do Plano de Negócios |
| 5 | Perguntas próprias de cada trilha |
| 6 | Etapa 5 no Plano de Negócios: as telas atuais passam para o desenho da Jornada Hard, com as mesmas respostas e os mesmos cálculos |

**Situação:** a entrega 1 está implementada, e o CriarCE a validou em 24/12/2026. A aprovação do texto de finalidade dos dados continua em aberto, à parte. A especificação da entrega 2 foi aprovada na mesma data.

**Ordem:** o código de uma entrega começa depois da validação da entrega anterior. Especificações, decisões e desenhos podem adiantar.

A etapa 5 já funciona hoje para o Plano de Negócios, com ajuda da IA e sem a dica do Ivo. O relatório em PDF mantém o visual atual em todas as entregas.

**Tela ainda sem desenho:** montagem da Lista de Compras.

**Componentes ainda sem desenho, para a entrega 6:** abas, tabelas, gráficos, cartões de indicador e painel de ajuda "(i)".
