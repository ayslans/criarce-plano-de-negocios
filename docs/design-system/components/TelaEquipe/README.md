A equipe da startup, em `/equipe`, com pessoas e convites. No app com servidor e no protótipo navegável, desde a entrega 2. Os exemplos são fictícios.

- O caminho fica na TelaMapa, no link "Equipe". A barra mantém "Jornada" e "Meus documentos".
- O Ivo aparece só para quem ainda não tem equipe, na pose "frente", com a fala "Aqui fica a sua equipe. Convide quem constrói a startup com você, para preencherem os documentos juntos."
- Com a equipe em formação ou formada, a tela não tem o Ivo, nem para a representante nem para integrante.
- As faixas da prévia separam as situações e não fazem parte da tela.
- Quem ainda não preencheu as boas-vindas vai primeiro a elas, porque a equipe usa o nome da startup.
- Na entrega 4, a equipe tem um só Documento de Requisitos e um só Levantamento Técnico. Se já houver um, o aceite do convite diz antes: "A equipe já tem um Documento de Requisitos. O seu fica guardado na sua conta e volta se você sair. Copie dele o que quiser aproveitar."
- Prazos de convite aparecem por extenso: "Válido até 31 de dezembro de 2026".

| Situação | O que a tela mostra |
|---|---|
| Sem equipe | O que muda, os documentos que passam a ser da equipe e "Criar equipe". Sem documentos: "Você ainda não tem documentos. Os que a equipe criar ficam visíveis para todos." |
| Equipe em formação | Uma pessoa, com tudo editável, e a ação "Desfazer equipe" |
| Equipe formada | Duas pessoas ou mais |
| Representante | Convites, "Convidar colega", "Passar representação" e "Encerrar" |
| Integrante | Pessoas e "Sair da equipe", sem convites nem ações sobre os colegas |

- Pessoa sem nome gravado aparece pelo e-mail.
- Convites usam as etiquetas e as ações da TelaAdministracao, inclusive a regra de "E-mail apagado", sem ações.
- Se convidar falhar, o e-mail digitado permanece, e o erro fica junto do campo.
- Sem o envio de e-mails configurado, o texto junto do campo é o da TelaAdministracao: "O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso."
- A equipe tem até dez convites pendentes. No limite, o erro é "A equipe já tem dez convites pendentes. Cancele um deles para convidar outra pessoa."
- Se o endereço chegar ao limite, de um envio por minuto e cinco por hora, o erro é "Este endereço recebeu um convite há pouco. Aguarde para enviar outro."
- A equipe envia até vinte convites por hora. No limite, o erro é "A equipe enviou muitos convites na última hora. Aguarde para enviar outro."
- Nos três limites, o erro fica junto do campo, e o e-mail digitado permanece.
- Se a leitura falhar, a mensagem é "Não foi possível carregar a sua equipe.", com "Tentar novamente".

**Confirmações**

Toda ação que encerra algo pede confirmação, diz o efeito e traz a opção "Voltar".

| Ação | Efeito informado |
|---|---|
| Encerrar participação | "Os documentos ficam com a equipe. Bruna volta aos que trouxe, como estavam no dia da entrada." |
| Sair da equipe | "Os documentos ficam com a equipe. Você volta aos que trouxe, como estavam no dia da entrada." |
| Passar representação | "Bruna passa a convidar colegas e a encerrar participações. Você continua na equipe, como integrante." |
| Desfazer equipe | "Os documentos voltam para a sua conta, no estado mais recente. Se você guardou um do mesmo tipo ao entrar, vale o da equipe. Os convites pendentes e o vínculo com o mentor terminam." Na entrega 3, com um documento já enviado, continua com "Envios, pareceres e fases concluídas ficam guardados com esta equipe e não passam à próxima." Na entrega 4, com uma lista já enviada, começa com "Envios, pareceres, listas de compras e fases concluídas". |
| Cancelar convite | "O link enviado deixa de valer." |

Os títulos são "Encerrar a participação de Bruna Reis?", "Sair da equipe da Maré Clara?", "Passar a representação a Bruna Reis?" e "Desfazer a equipe da Maré Clara?". Títulos e avisos levam o nome completo, porque duas pessoas podem ter o mesmo primeiro nome.

Criar, aceitar, sair e desfazer salvam antes o que falta. Se algo não puder ser salvo, a ação não segue, e a tela diz: "Não foi possível salvar suas alterações em Plano da Marina, e por isso nada foi mudado. Abra o plano, resolva o que falta e tente novamente.", com "Abrir o plano".

Sem resposta do servidor: "Não foi possível confirmar. Confira a conexão e tente novamente." A equipe é lida de novo.

Ao abrir, o foco entra na confirmação. Esc equivale a "Voltar". Ao fechar, o foco retorna ao botão que a abriu.

A representante com colegas passa a função antes de sair. Até lá, "Sair da equipe" fica desativado, com a explicação "Para sair, passe antes a representação a um colega." sempre à vista e ligada ao botão por `aria-describedby`.

**Recusas**

Aparecem junto da ação ou do campo quando a equipe mudou depois que a tela foi aberta. A lista é lida de novo.

| Situação | Texto |
|---|---|
| Convite a quem já está na equipe | "Esta pessoa já participa da equipe." |
| Ação sobre quem acabou de sair | "Esta pessoa não participa mais da equipe." |
| Desfazer com colegas na equipe | "Para desfazer a equipe, encerre antes a participação dos colegas." |
| Sair estando sozinha | "Você é a única pessoa da equipe. Para encerrá-la, use "Desfazer equipe"." |

**Mudanças feitas por outra pessoa**

A tela passa ao estado novo, com um aviso no topo: "Bruna Reis agora representa a equipe.", "Você agora representa a equipe." ou "Você não participa mais da equipe que estava nesta tela."

**Aviso de seção alterada**

Aparece no topo da tela do documento, com `role="alert"` e sem o Ivo, quando a mesma seção mudou enquanto a pessoa escrevia. Nenhum texto é substituído sem escolha.

| Estado | Texto | Ações |
|---|---|---|
| Seção alterada | "Esta seção mudou em outra janela ou por um colega. O seu texto está na tela e ainda não foi salvo." | "Ver o texto do colega", "Manter o meu" |
| Vendo o outro texto | "Este é o texto salvo. O seu continua guardado nesta aba." | "Usar este texto", "Voltar ao meu" |
| Outro documento | "Este plano mudou de lugar. O texto não foi gravado. Copie o que precisar antes de sair desta tela." | "Ver meus documentos" |
| Fora da equipe | "Você não participa mais desta equipe. O texto não foi gravado. Copie o que precisar antes de sair desta tela." | "Ver meus documentos" |

"Ver o texto do colega" e "Manter o meu" leem de novo o texto salvo. Se essa leitura falhar, o conflito e o texto da pessoa permanecem na tela, com a explicação "Não foi possível ler o texto salvo. O seu continua na tela. Tente novamente."

"Outro documento" aparece quando essa leitura traz um plano diferente do que estava aberto, como acontece quando a pessoa entra em uma equipe com o plano aberto. Nenhum dos dois é alterado.

Com mais de uma seção alterada, ou quando ela é de outra tela, o aviso traz antes o nome da seção, com link até ela. Quem saiu da equipe com a escolha em aberto passa a ver "Fora da equipe".

Em "Outro documento" e "Fora da equipe", o aviso lista as seções com texto não salvo, com link até cada uma: "Texto não salvo em: Capa, Análise FOFA." A lista inclui as que ainda não tinham sido enviadas, porque "Ver meus documentos" descarta todas.

Enquanto o texto salvo aparece, os campos da seção ficam só para leitura, no estado próprio do Campo.

Enquanto a escolha não é feita, a situação do salvamento é "Não salvo, escolha o texto".
