Onde a equipe do CriarCE convida mentores e define quem acompanha cada startup, em `/administracao`. No app com servidor e no protótipo navegável, desde a entrega 2. Os exemplos são fictícios.

**Mentores**
- O convite pede só o e-mail. Se o envio falhar, o que foi digitado permanece, e o erro fica junto do campo.
- Sem o envio de e-mails configurado, o texto junto do campo é "O envio de e-mails ainda não está configurado. Os convites ficam disponíveis depois disso." O campo fica só para leitura, e o botão, inativo.
- Se o endereço chegar ao limite, de um envio por minuto e cinco por hora, o erro é "Este endereço recebeu um convite há pouco. Aguarde para enviar outro."
- "Encerrar acesso" fica junto de cada mentor. A lista se chama "Contas de mentor", porque quem já teve o acesso encerrado continua nela, com a etiqueta "Acesso encerrado" e sem ações.
- Cada mentor traz o e-mail e quantas startups acompanha: "acompanha 1 startup", "acompanha 2 startups" ou "sem startups".

| Convite | Etiqueta | Ações |
|---|---|---|
| Pendente | info | Reenviar, Cancelar |
| Não enviado | alerta | Reenviar, Cancelar |
| Vencido | neutro | Reenviar |
| Cancelado | neutro | Nenhuma |
| Aceito | aceito | Nenhuma |

- Reenviar cria um link novo, e o anterior deixa de valer.
- Depois de 90 dias, o e-mail de um convite vencido ou cancelado é apagado. A linha mostra "E-mail apagado" e não tem ações, nem "Reenviar".

**Startups**
- Cada startup traz o nome, o número de pessoas e o mentor atual. Documentos não aparecem. O mentor aparece com nome e e-mail.
- Sem mentor, a linha traz a escolha e "Vincular mentor". Com mentor, traz "Encerrar vínculo". Trocar é encerrar um vínculo e criar outro.
- A escolha mostra nome e e-mail, porque duas pessoas podem ter o mesmo nome, e só traz mentores com acesso. Sem nenhum, a linha diz "Convide um mentor para definir quem acompanha." no lugar da escolha.
- O texto "Uma startup aparece aqui depois de criar a equipe." fica sempre à vista, inclusive com a lista vazia.

**Fases**, na entrega 3
- Cada startup traz a ação "Fases", que abre a lista das 11 fases na própria linha.
- Uma fase sem documento traz "Registrar conclusão" ou, depois de concluída, a data, quem registrou e "Desfazer".
- As fases 2 e 5 não têm ação. O texto é "O aceite do Plano de Negócios conclui esta fase." ou "O aceite do Documento de Requisitos conclui esta fase."
- Documentos e pareceres continuam fora desta tela.
- Uma equipe desfeita não traz "Fases".
- Um nome que não pode ser lido aparece como "Nome indisponível". As demais startups continuam na tela, também em TelaStartupsMentor.

**Confirmações**, com a opção "Voltar"

| Ação | Efeito informado |
|---|---|
| Encerrar acesso | "As sessões e os vínculos terminam agora. Os registros permanecem." |
| Encerrar vínculo | "Helena Prado deixa de ver a situação dos documentos da Maré Clara. Os registros permanecem." |
| Cancelar convite | "O link enviado deixa de valer." |
| Registrar conclusão | "A fase passa a constar como concluída no mapa da Maré Clara, com o selo." |
| Desfazer conclusão | "A fase volta a ficar em aberto no mapa da Maré Clara. O registro anterior permanece." |

- Ao abrir, o foco entra na confirmação. Esc equivale a "Voltar". Ao fechar, o foco retorna ao botão que a abriu.
- Se a leitura falhar, a tela explica e traz "Tentar novamente". Uma falha nunca aparece como lista vazia. Se a ação foi concluída e só a releitura falhou, a confirmação fecha, e a tela mostra essa mesma falha de leitura.
- As faixas da prévia separam as fases e a confirmação e não fazem parte da tela.
- O Ivo não aparece na administração.

**Mensagens**

| Situação | Texto |
|---|---|
| Convite enviado | "Convite enviado." |
| E-mail fora do formato | "Informe um e-mail válido." |
| Pergunta ao cancelar | "Cancelar o convite de {e-mail}?" |
| Falha de rede ao convidar | "Não foi possível enviar o convite. Confira a conexão e tente novamente." |
| Falha de rede nas outras ações | "Não foi possível concluir. Confira a conexão e tente novamente." |
| Pergunta ao encerrar acesso | "Encerrar o acesso de {nome}, {e-mail}?" |
| E-mail alterado durante o encerramento | "O e-mail desta conta acabou de mudar. Tente novamente." |
| Pergunta ao registrar | "Registrar a fase 1, Desenvolvimento de Hardware, como concluída pela Maré Clara?" |
| Pergunta ao desfazer | "Desfazer a conclusão da fase 1, Desenvolvimento de Hardware, da Maré Clara?" |
| Pergunta ao encerrar vínculo | "Encerrar o vínculo de {mentor} com a {startup}?" |
| Vincular sem escolher | "Escolha um mentor." |
| Startup já acompanhada | "Esta startup já tem mentor. Encerre o vínculo atual antes de criar outro." |
| Mentor com acesso encerrado | "O acesso deste mentor foi encerrado. Escolha outro." |
| Registro inexistente | "Mentor não encontrado.", "Startup não encontrada." ou "Vínculo não encontrado." |
| Equipe desfeita | "Esta equipe foi desfeita." |
| Falha ao ler a tela | "Não foi possível carregar a administração." |
| Falha ao ler a conta, em qualquer área | "Não foi possível carregar sua conta." |

- As linhas de convite aceito e cancelado trazem a data: "Aceito em" ou "Cancelado em", por extenso.
- Uma ação recusada relê a lista, para a linha mostrar a situação atual.
