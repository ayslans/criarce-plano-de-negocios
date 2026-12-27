Entrada própria do mentor, em `/entrar/mentor`, e aceite dos convites de mentor e de equipe, em `/convite`. No app com servidor, desde a entrega 2.

- A conta de mentor existe só por convite do CriarCE. Não há cadastro aberto nesta tela.
- A tela da startup traz o link "Sou mentor", e esta traz "Sou de uma startup".
- O tipo de conta é definido no servidor. A tela escolhida nunca concede acesso de mentor.
- Conta com acesso encerrado vê só "Esta conta não está ativa.", com a ação "Sair". Um novo convite reativa o acesso.
- Fica sobre o fundo `preto` da entrada atual, com o logo e as imagens do portfólio.
- As duas entradas trazem as opções do login atual: Google, e-mail com senha, "Criar ou trocar senha" e "Entrar com código".
- O Ivo não aparece na entrada do mentor nem no convite.
- Na prévia, a legenda acima de cada cartão nomeia a situação e não faz parte da tela.

**Situações do convite**

| Situação | O que a tela mostra |
|---|---|
| Sem o link | "Abra o convite pelo link do e-mail." |
| Pedir entrada | As mesmas opções da entrada do mentor, sem o link para a outra entrada |
| Confirmar, mentor | O nome, já preenchido quando a conta o tem, porque o parecer vai citá-lo |
| Confirmar, equipe | O nome da startup e a lista dos documentos que os colegas passam a ver. Sem documentos: "Você ainda não tem documentos para levar à equipe." |
| Outro e-mail | A explicação e "Sair e entrar com outro e-mail". O endereço convidado nunca aparece |
| Recusado, por equipe | "Você já participa de uma equipe. Saia dela para aceitar este convite." |
| Recusado, por tipo de conta | "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite." |
| Não disponível | "Este convite não está mais disponível. Peça um novo a quem convidou você." Vale para convite vencido, usado, cancelado ou substituído |
| Falha de rede | A explicação e "Tentar novamente", sem reabrir o e-mail |

- O nome da startup aparece só depois de confirmado o e-mail da pessoa convidada.
- "Sair e entrar com outro e-mail" pode ocupar duas linhas no celular.
- Nas duas situações de "Recusado", a ação é "Ir para a minha conta", que leva à área da pessoa. É ali que ela sai da equipe ou da conta.
- Quem já entrou e abre `/entrar/mentor` segue direto para a sua área.
- Os títulos de "Recusado" e de falha de rede repetem "Você recebeu um convite".
- Falha ao abrir: "Não foi possível abrir o convite. Confira a conexão e tente novamente."
- No convite de equipe, se a pessoa criou um documento depois de abrir a tela, o aceite espera, a lista é atualizada e a tela diz: "Os seus documentos mudaram. Confira a lista antes de aceitar."
- Falha ao aceitar: "Não foi possível aceitar o convite. Confira a conexão e tente novamente."
- Falha ao ler a conta, depois de "Ir para a minha conta": "Não foi possível carregar sua conta. Confira a conexão e tente novamente."
- No protótipo navegável, `/convite` mostra "Esta tela faz parte do app com servidor."

**E-mails do convite**

Os dois têm o assunto "Convite para a Jornada Hard, do CriarCE" e não citam a startup nem quem convidou.

- **Mentor:** "Você recebeu um convite para atuar na mentoria da Jornada Hard, do CriarCE."
- **Equipe:** "Você recebeu um convite para participar da equipe de uma startup na Jornada Hard, do CriarCE."
- **Nos dois, em seguida:** o link e "O convite vale por 7 dias e funciona uma vez, com este endereço de e-mail. Se você não esperava este convite, ignore esta mensagem."
