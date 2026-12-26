Confirmação do envio de um documento ao mentor, em `/documentos/[tipo]/enviar`. No protótipo navegável e, desde a entrega 3, no app com servidor.

- A tela explica a pausa na edição antes da confirmação e avisa que "Dados dos empreendedores" também será lido.
- No Plano de Negócios, a fala é "O essencial do seu plano está preenchido, {nome}. Revise com calma e, quando quiser, envie para {mentor}." O app confere só quatro pontos, e por isso não diz que todas as seções foram respondidas.
- Com mais de um plano, a escolha vem antes da confirmação, sem opção marcada: "Esta escolha é definitiva. Os outros planos continuam como rascunhos."
- "Você recebe um e-mail quando o parecer chegar." aparece só com o envio de e-mails configurado.
- Se um colega gravou depois que a tela foi aberta, a mensagem é "Um colega atualizou o plano. Confira o texto e envie de novo."
- Se faltar alguma seção, a fala e a lista mostram quais são, com links para cada uma.
- Depois do envio, a fala passa a "Documento enviado! Enquanto a avaliação acontece, você pode seguir em outro documento.", com a ação "Ver meus documentos".

**Quando o envio ainda não é possível**, o documento segue editável, e a tela traz o motivo e o próximo passo:

| Motivo | Texto | Ação |
|---|---|---|
| Sem equipe | "O envio é feito em equipe. Crie a sua e convide uma pessoa." | Criar equipe |
| Uma só pessoa | "A equipe precisa de duas pessoas para enviar. Convide um colega." | Ver equipe |
| Sem mentor | "A equipe do CriarCE ainda vai indicar quem acompanha a sua startup. Enquanto isso, você pode revisar o plano." | Continuar editando |
| Não é representante | "Quem envia é {nome}, que representa a equipe. Avise que o plano está pronto." | Ver equipe |

- As faixas da prévia separam as situações e não fazem parte da tela.
- Na entrega 4, a tela serve também ao Documento de Requisitos e ao Levantamento Técnico, com o nome de cada um e sem a escolha de plano. A fala é "As seis seções estão preenchidas, {nome}. Revise com calma e, quando quiser, envie para {mentor}."
- Nos outros dois documentos, "documento" toma o lugar de "plano" nos textos: "Enquanto isso, você pode revisar o documento.", "Avise que o documento está pronto." e "Um colega atualizou o documento. Confira o texto e envie de novo."
- Cada seção que falta tem um link que leva direto ao campo dela.
