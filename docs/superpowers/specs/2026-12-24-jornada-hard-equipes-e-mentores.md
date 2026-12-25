# Jornada Hard: equipes, mentores e administração do CriarCE

Segunda entrega da evolução do app. Situação: aprovada pelo usuário em 24/12/2026. Complementa a [especificação geral](2026-12-24-jornada-hard-design.md), seções 2.2 e 8. Tickets: [#118](https://github.com/ayslans/criarce-plano-de-negocios/issues/118) a [#130](https://github.com/ayslans/criarce-plano-de-negocios/issues/130).

## 1. Intenção

Uma startup trabalha em equipe, e cada equipe tem um mentor que a acompanha. Hoje o app conhece só pessoas isoladas: colegas não veem o mesmo plano, e quem orienta não vê nada. Esta entrega cria os três papéis e a ligação entre eles, que são a base do envio e do parecer da entrega 3.

**Quem usa:** a equipe da startup, o mentor e a equipe do CriarCE.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- Colegas veem e editam a mesma jornada e os mesmos documentos (E6, RF47, RF48).
- O mentor entra só por convite e vê só as startups vinculadas a ele (M1, M2, RF65 a RF68, RF81).
- O CriarCE convida mentores, cria vínculos e encerra acessos no próprio app (C1, C2, RF80, RF82 a RF84).
- Nada do que já existe se perde na passagem para a equipe, e a passagem tem volta.

**Não objetivos**
- Envio de documento, leitura pelo mentor, parecer, prazos e avanço das fases (entrega 3). A seção 9 só define como a leitura vai funcionar.
- Lista de Compras (entrega 4).
- Edição em tempo real, presença de colegas na tela e permissões por documento.
- Participar de mais de uma equipe e convidar administradores pela tela.

**Antiobjetivos**
- Uma pessoa perder o acesso aos próprios planos ao entrar em uma equipe ou sair dela.
- O texto de um colega ser substituído sem aviso.
- O mentor alcançar um documento em preenchimento, por qualquer caminho.
- Exigir equipe de quem hoje usa o app sozinho.

## 3. Decisões

O usuário escolheu a primeira e aprovou as demais, propostas por este documento, em 24/12/2026.

| Nº | Assunto | Escolha | Motivo |
|---|---|---|---|
| D1 | Mentores por startup | **Um por vez.** Trocar é encerrar um vínculo e criar outro | O envio tem um só destinatário, e há um só parecer |
| D2 | Edição e envio | Todos editam. Só a pessoa representante convida, encerra participações e, na entrega 3, envia. Ela pode passar a função a um colega | Ninguém pausa a edição dos demais sem combinar |
| D3 | Administração do CriarCE | Um comando no servidor define e retira administradores | Não cria um caminho pela tela para o acesso mais amplo |
| D4 | Mínimo de duas pessoas | Com uma pessoa, a tela mostra "Equipe em formação", e tudo continua editável. O mínimo vale para o envio | O preenchimento não espera o colega |
| D5 | Tipo e equipe | Uma conta tem um só tipo. Uma pessoa participa de uma equipe por vez | Cada tela e cada rota têm um só público |
| D6 | Saída | Os documentos ficam com a equipe. A pessoa volta à própria conta, com os documentos que trouxe, no estado do dia da passagem | O trabalho comum permanece, e ninguém fica sem o que já era seu |
| D7 | Mais de um plano | Todos passam à equipe. O plano da jornada é escolhido no primeiro envio, na entrega 3 | Antes do envio, a escolha não muda nada na tela |
| D8 | Edição simultânea | A gravação feita sobre um texto que um colega já mudou é recusada, e a pessoa escolhe qual manter | Protege o texto sem reservar seções |
| D9 | Conta da equipe | A equipe tem conta, chave e isolamento próprios, e recebe cópias (seção 4) | Mantém as regras de isolamento atuais |
| D10 | Perfil | Nome, papel, telefone e confirmação de idade são da pessoa. Startup, cidade e trilha são da equipe | Cada dado tem um só dono |
| D11 | Dados visíveis | O administrador vê nomes, e-mails de mentores e de convites, vínculos e datas, sem documentos. O aceite da IA continua por pessoa | Só o necessário para organizar o acompanhamento |
| D12 | Convite | Uso único, 7 dias, reenvio que invalida o anterior, cancelamento a qualquer momento e e-mail sem o nome da startup | Um link antigo ou encaminhado não abre acesso |
| D13 | Guarda de convites | 90 dias depois de vencido ou cancelado, o e-mail é apagado, e o registro fica | Guarda o histórico sem manter o dado de quem não entrou. A limpeza ocorre na criação de um novo convite, como já se faz com os códigos de entrada |
| D14 | Pessoa de teste do CriarCE | O protótipo ganha Rafael Nunes, fictício, para mostrar a administração | O CriarCE avalia as próprias telas antes de usar o app |

**Efeito de D5:** uma conta com documentos ou equipe não vira mentor nem administrador. Quem já usa o app como startup precisa de outro e-mail para esses papéis. Um perfil sem documentos não impede a mudança e continua guardado.

## 4. Abordagens para os dados da equipe

| Opção | Resumo | O que custa | Decisão |
|---|---|---|---|
| **Conta própria da equipe** | A equipe recebe conta e chave, e os documentos são copiados para ela | Uma passagem com cópia e um comando de volta | **Escolhida** |
| Conta de quem cria a equipe | Os colegas passam a usar a conta dessa pessoa | A saída dela levaria os documentos de todos | Descartada |
| Contas separadas, com regra por equipe | O banco confere a equipe em cada linha | Muda todas as políticas de isolamento e a cifra de cada documento | Descartada |

## 5. Percursos

```
Startup     /entrar → /jornada ⇄ /equipe → convida colega
Colega      e-mail → /convite → entra → vê o que será partilhado → confirma → /jornada
Mentor      e-mail → /convite → entra → confirma o nome → /mentor ⇄ /mentor/startups
CriarCE     /entrar → /administracao (Mentores, Startups)
```

- O destino depois do login vem do tipo gravado: `startup` vai a `/jornada`, `mentor` a `/mentor` e `criarce` a `/administracao`. A tela usada para entrar não muda isso.
- `/entrar` ganha o link "Sou mentor", e `/entrar/mentor`, o link "Sou de uma startup". Nenhuma das duas oferece cadastro de mentor.
- Sem sessão, `/equipe`, `/mentor` e `/administracao` levam à entrada. Com o tipo errado, a tela leva ao destino da própria pessoa.

## 6. Telas

Os desenhos entram no design system antes do código (#121). Barra, cores, etiquetas e textos seguem o guia.

### 6.1 Equipe (`/equipe`)

O caminho fica no mapa, junto de "Editar perfil" e "Trocar trilha". A barra mantém as duas opções atuais.

```
Equipe da Maré Clara                      [Equipe em formação]
Vocês veem a mesma jornada e os mesmos documentos.

Pessoas
  Caio Torres     Coordenação     Representante
  Bruna Reis      Produto         [Passar representação] [Encerrar]

Convites
  colega@exemplo.com   Válido até 31/12      [Reenviar] [Cancelar]

[Convidar colega]                                [Sair da equipe]
```

- Sem equipe, a tela explica o que muda, lista os documentos que passam a ser comuns e oferece "Criar equipe". Quem ainda não preencheu as boas-vindas vai primeiro a elas, porque a equipe usa o nome da startup.
- Só a representante vê convites e ações sobre os colegas.
- A representante com colegas passa a função antes de sair. Sozinha, ela vê "Desfazer equipe", que devolve os documentos à própria conta no estado mais recente.
- Toda ação que encerra algo pede confirmação e diz o efeito.

### 6.2 Convite (`/convite`)

- Sem sessão, pede a entrada. Com outro e-mail, explica e oferece "Sair e entrar com outro e-mail", sem mostrar o endereço convidado.
- Convite de equipe: mostra o nome da startup só depois de confirmar o e-mail, lista os documentos da pessoa que os colegas passarão a ver e pede confirmação.
- Convite de mentor: pede o nome, já preenchido quando a conta o tem, porque o parecer vai citá-lo. O nome confirmado permanece nas entradas seguintes pelo Google.
- Convite vencido, usado, cancelado ou substituído recebe a mesma explicação: "Este convite não está mais disponível. Peça um novo a quem convidou você."

### 6.3 Mentor (`/mentor` e `/mentor/startups`)

- "Avaliações" mostra "Nenhum documento aguarda o seu parecer agora.", até a entrega 3.
- "Startups" lista as vinculadas, com o Plano de Negócios em "Não iniciado" ou "Em preenchimento", e informa que o conteúdo aparece quando a startup enviar o documento. Não há botão de abrir.
- Sem vínculos: "Os vínculos são criados pela equipe do CriarCE."

### 6.4 Administração (`/administracao`)

- **Mentores:** convidar por e-mail, acompanhar convites (pendente, aceito, vencido, cancelado ou não enviado), reenviar, cancelar e encerrar acesso.
- **Startups:** cada equipe com o nome da startup, o número de pessoas e o mentor atual, e as ações "Vincular mentor" e "Encerrar vínculo". Uma startup só aparece depois de criar a equipe, e a tela informa isso.
- Encerrar acesso explica que as sessões e os vínculos terminam e que os registros permanecem.

O Ivo não aparece em 6.2, 6.3 e 6.4 (RF45). Em 6.1, aparece só para quem ainda não tem equipe, com uma pose existente e uma fala de até três frases.

## 7. Dados

Uma ou mais migrações, só com acréscimos. As contas atuais viram `startup`, e nenhum documento muda até a pessoa criar uma equipe ou entrar em uma.

| Tabela | Conteúdo |
|---|---|
| `users` | Ganha `tipo` (`startup`, `mentor` ou `criarce`, padrão `startup`) e `acesso_encerrado_em` |
| `equipes` | Id, nome da startup cifrado, criação e encerramento |
| `equipe_pessoas` | Equipe, pessoa, papel (`representante` ou `integrante`), nome e função cifrados, entrada e saída. Uma participação ativa por pessoa e uma representante ativa por equipe |
| `equipe_passagens` | Participação, documento de origem e cópia na equipe, só com identificadores. Permite a volta mesmo quando o id do plano muda na chegada |
| `convites` | E-mail, tipo (`mentor` ou `equipe`), equipe, hash do token, autoria, criação, validade, envio, aceite e cancelamento. Um pendente por e-mail, tipo e equipe |
| `vinculos` | Mentor, equipe, criação, encerramento e autoria. **Um ativo por equipe** (D1) |

- Os limites "um ativo" e "um pendente" são índices únicos parciais. Encerrar é gravar a data, nunca apagar a linha.
- A conta da equipe é uma linha em `security.accounts`, com o sujeito `equipe:{id}`, que não se confunde com o de uma pessoa. As políticas de isolamento não mudam.
- O nome da startup fica só em `equipes`, cifrado com a chave do servidor e contexto próprio. Assim, mentor e administrador o leem sem abrir a chave dos documentos. Cidade e trilha ficam na jornada da equipe.
- O nome e a função de cada colega, mostrados em `/equipe`, são cifrados com a chave da equipe e atualizados quando a pessoa grava o perfil. Sem eles, aparece o e-mail.

### 7.1 A conta usada em cada pedido

Um só ponto responde qual conta vale: a da equipe, com participação ativa, ou a da pessoa. Planos, jornada e sugestões da IA passam por ele. A autoria continua sendo a sessão de quem gravou.

A participação pode mudar entre a leitura e a gravação. Por isso, cada gravação pega uma trava compartilhada por pessoa e confere de novo a conta, dentro da própria transação. O papel de banco das gravações recebe leitura só das colunas de participação. Criar equipe, aceitar convite, encerrar participação e desfazer pegam a mesma trava, exclusiva. Se a conta mudou por entrada em equipe, o servidor refaz o pedido na conta nova. Se mudou por saída, a gravação é recusada com explicação, para que o texto da equipe não caia na conta pessoal.

### 7.2 Passagem para a equipe

A passagem ocorre em **uma só transação**, na mesma conexão, trocando a conta ativa entre a origem e o destino. Uma falha desfaz tudo, e repetir o pedido conclui sem duplicar.

1. Lê cada documento ativo da pessoa.
2. Grava a cópia na conta da equipe com o mesmo id e o mesmo número de versão, abre a cópia e compara com o original.
3. Marca o original como `archived`. O histórico anterior continua na conta de origem.

Regras:
- `archived` tem volta no banco. `tombstoned`, usado por `vincular.py`, é definitivo e não serve aqui.
- Se a equipe já tem um documento com o mesmo id, o de quem chega entra como documento novo, com outro id. É o caso de quem sai, edita e volta.
- Quem chega mantém a jornada da equipe. Os próprios dados de startup, cidade e trilha continuam guardados na conta pessoal e voltam a valer na saída.
- O reenvio de uma criação feita antes da passagem devolve o mesmo plano. Para isso, o id do plano novo deriva da pessoa e da chave de idempotência.
- `migrar` e `importar` reconhecem o original arquivado e não o recriam. Um plano antigo ainda não convertido vai para a conta atual da pessoa.

### 7.3 Volta

- **Saída de uma pessoa:** os originais dela voltam a `active`.
- **Desfazer a equipe**, na tela, com uma só pessoa, ou por comando de operação, em qualquer caso: cada pessoa recebe a versão mais recente dos documentos que trouxe. Os criados já na equipe, e os trazidos por quem já saiu, vão para a representante como documentos dela, sem tocar nos de quem saiu. O vínculo com o mentor e os convites pendentes terminam. Startup, cidade e trilha atuais também voltam com a representante.
- `docs/operacao.md` recebe o roteiro, com o backup do banco e das chaves antes da atualização.

### 7.4 Edição simultânea

- A leitura e a gravação do plano devolvem o número da versão em um cabeçalho. A gravação de uma seção informa a versão em que o texto daquela seção se baseou, e as gravações anteriores dela ainda sem resposta, para que a pessoa não entre em conflito com ela mesma. O valor identifica também o documento, porque cada conta tem a sua contagem.
- O servidor compara a seção atual com a daquela versão. Igual, grava, mesmo que outras seções tenham mudado. Diferente, responde 409 com motivo próprio e sem conteúdo.
- Na tela, o texto digitado permanece, a gravação automática daquela seção pausa, e a pessoa escolhe entre "Ver o texto do colega" e "Manter o meu". Ver o outro texto guarda o próprio, e a pessoa ainda pode voltar a ele.
- Versão desconhecida conta como conflito. Pedido sem versão, de uma aba aberta antes da atualização, é aceito nesta entrega.
- Na jornada (cidade, trilha e nome da startup), vale a última gravação: são três campos curtos e fáceis de corrigir.

## 8. Rotas e regras de acesso

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/conta` | Todos | Tipo, nome e se o acesso está ativo |
| `POST /api/convites/consultar` e `/aceitar` | E-mail convidado | Mostra o que o aceite faz e o conclui |
| `GET` e `POST /api/equipe` | Startup | Lê ou cria a equipe |
| `POST /api/equipe/convites`, `/{id}/reenviar`, `/{id}/cancelar` | Representante | Cuida dos convites |
| `POST /api/equipe/pessoas/{id}/encerrar`, `/representar` | Representante | Encerra a participação ou passa a função |
| `POST /api/equipe/sair`, `/desfazer` | Integrante; representante sozinha | Sai ou desfaz |
| `/api/administracao/convites`, `/mentores`, `/startups`, `/vinculos` | CriarCE | Convida, encerra acesso e cuida dos vínculos |
| `GET /api/mentor/startups` e `/{id}` | Mentor | Lista as vinculadas e a situação do plano |

- `/api/plans`, `/api/jornada` e a IA passam a exigir o tipo `startup`. `GET` e `PUT /api/jornada` mantêm o formato atual e ganham o campo `equipe`, com startup, cidade e trilha, para preencher as boas-vindas de quem chega.
- O tipo é lido do banco a cada pedido, junto da sessão, e nunca vai no token. Mudar o tipo vale no pedido seguinte.
- Sem sessão, 401. Tipo errado ou acesso encerrado, 403. Banco fora do ar, 503. Startup inexistente e startup sem vínculo recebem o mesmo 403. Com o login desativado, só fora de produção, as rotas novas respondem 404.
- Uma única função responde se há vínculo ativo entre mentor e equipe, e toda rota do mentor a consulta a cada pedido.
- Encerrar o acesso de um mentor termina, em uma transação, as sessões, os vínculos e os convites pendentes. A pessoa ainda consegue entrar, mas só vê "Esta conta não está ativa." e pode aceitar um novo convite, que reativa o acesso sem recriar vínculos.

**Convites**
- O banco guarda só o hash do token. O link leva o token depois de `#`, para que ele não chegue ao servidor no endereço nem aos registros. A página o guarda na sessão da aba e o retira do endereço.
- Na volta do Google, o destino vem de uma lista fixa, no cookie assinado do login.
- O aceite exige sessão com o mesmo e-mail, já confirmado. Repetir o aceite pela mesma pessoa devolve o mesmo resultado.
- Qualquer conta pode criar uma equipe e, com isso, fazer o app enviar e-mails. Por isso há limites: um envio por minuto e cinco por hora para o mesmo endereço, dez convites pendentes por equipe e vinte envios por hora por equipe, somados aos que a representante criou em equipes anteriores. O limite por endereço vale entre equipes: a recusa diz só que aquele e-mail recebeu um convite há pouco, sem dizer de quem. A rota de aceite entra no limite por IP do Nginx.
- Se o envio falhar, o convite fica como "não enviado", com a ação "Reenviar". Sem o Resend configurado, a tela informa isso.
- A resposta ao convidar não revela se o e-mail já tem conta ou equipe.

**Comandos de operação:** `db:administrador <e-mail>`, com opção de retirar, e `db:desfazer-equipe`. O primeiro exige que a pessoa já tenha entrado uma vez e recusa contas com documentos ou equipe.

## 9. Como o mentor lerá o documento enviado (entrega 3)

| Opção | Resumo | Decisão |
|---|---|---|
| **Ler a versão enviada** | O envio registra o número da versão, e o banco libera ao mentor só ela | **Escolhida**: não duplica o conteúdo |
| Cópia com chave própria | O envio grava outra cópia cifrada | Descartada: dois lugares para guardar, copiar e excluir |
| Uma chave por documento | Cada documento tem a sua chave | Descartada: exige converter tudo o que já está gravado |
| Abrir a conta da equipe | O mentor usa a conta da equipe | Descartada: a proteção dependeria só do código da rota |

- `entity_versions` já guarda cada versão, cifrada e imutável. Um papel de banco próprio, só de leitura, enxerga uma linha apenas quando há envio registrado daquela versão e vínculo ativo com aquele mentor. A rota confere o mesmo de forma independente.
- A leitura começa no envio e vale para os estados "Em avaliação" e "Aceito". Em "Ajustes solicitados", o mentor vê os pareceres, e o conteúdo volta com o novo envio.
- O fim do vínculo encerra a leitura no pedido seguinte. Documento, envio e pareceres permanecem com a equipe.
- O servidor usa a chave da equipe durante a leitura. É o risco aceito desta opção. A futura limpeza de versões deve preservar as enviadas.
- O documento vai inteiro, inclusive "Dados dos empreendedores", que traz nome e experiência dos sócios. A tela de envio avisa antes da confirmação.

| Ameaça | Proteção | Teste a escrever em #135 |
|---|---|---|
| Conta de startup pede a leitura do mentor | Tipo conferido no servidor | 403 com qualquer corpo ou cabeçalho |
| Mentor sem vínculo ou com vínculo encerrado | Vínculo conferido na rota e na política | Negado nas duas camadas, inclusive em sessão aberta |
| Documento em preenchimento | Só há liberação para versão enviada | Consulta direta ao banco não devolve versões posteriores |
| Erro de programação na rota | A política do banco nega por conta própria | Consulta sem filtro devolve só a versão enviada |
| Cópia do banco sem a chave mestra | Conteúdo cifrado | Nenhum texto legível nas tabelas novas |

## 10. Restrições

- Valem as restrições da seção 9 da especificação geral, os requisitos RNF01 a RNF15 e a regra de não registrar conteúdo, e-mail, nome ou token em logs.
- Nenhuma dependência nova, em npm ou Python.
- A auditoria de convites, vínculos e encerramentos guarda só identificadores.
- O pool tem cinco conexões por réplica: uma operação não pede a segunda enquanto segura a primeira.
- Exemplos e testes usam só dados fictícios. Os testes simulam o Resend.
- O protótipo publicado segue sem servidor: equipe, startups da mentora e administração usam dados do navegador, sem convite real.

## 11. Critérios de aceite

1. Duas pessoas da mesma equipe leem a mesma jornada e os mesmos documentos, e a tela passa de "Equipe em formação" para "Equipe formada" (E6.1, E6.2, RF47, RF48).
2. Depois da passagem, cada documento tem o mesmo conteúdo de antes, nenhum aparece em dobro, e uma falha no meio não deixa efeito (RF48, RNF14).
3. Quem sai volta aos próprios documentos, e o pedido seguinte já não alcança a equipe, inclusive em sessão aberta (RNF08).
4. Desfazer a equipe devolve os documentos com o que foi escrito depois da passagem.
5. Quem não tem equipe continua a usar o app como hoje (RF07).
6. Dois colegas gravam seções diferentes sem conflito. Na mesma seção, nenhum texto é substituído sem escolha (RF48, RNF06).
7. O mentor convidado aceita o convite, por Google ou por e-mail, e chega a "Avaliações" (M1.1, M1.2, RF65, RF80, RF81).
8. Outro e-mail, convite usado ou convite vencido não criam conta de mentor (RF81).
9. Uma conta de startup recebe 403 na área do mentor e na administração (M1.3, RF66).
10. O mentor vê só as startups vinculadas e a situação do plano. Nenhuma resposta traz conteúdo, título ou nome do plano (M2.1, M2.2, RF67, RF68).
11. O CriarCE cria e encerra vínculos, uma equipe nunca tem dois mentores ativos, e o encerramento vale no pedido seguinte (C2.1, C2.2, RF83, RF84).
12. Encerrar o acesso de um mentor termina sessões e vínculos, e nenhuma linha é apagada (C1.2, RF82).
13. As telas novas funcionam por teclado, nos dois temas e em 360, 768, 1024 e 1440 px.
14. A busca nos registros da API e do Nginx, depois do percurso completo, não encontra e-mail, nome, token nem texto de documento (RNF11).

## 12. Ordem de construção

Três partes, cada uma com seu PR, para que a revisão seja viável e a `main` funcione ao fim de cada uma.

| Parte | Conteúdo | Tickets |
|---|---|---|
| 1. Papéis e convite | Tipo de conta, administrador, convite de mentor e entrada do mentor | 122 a 124 |
| 2. Equipe | Conta da equipe, passagem e volta, edição simultânea e convite de colegas | 125 a 127 |
| 3. Acompanhamento | Vínculos, startups do mentor, protótipo e validação | 128 a 130 |

Antes da parte 1, o design system recebe as regras e os desenhos (tickets 119 a 121). O código espera a validação da entrega 1 pelo CriarCE, conforme a especificação geral.

## 13. Em aberto, sem impedir esta entrega

- Prazo vencido e conclusão das fases sem documento (entrega 3).
- Representante que deixa de usar o app sem passar a função: nesta entrega, o CriarCE desfaz a equipe por comando, e os colegas criam outra.
- Número máximo de pessoas por equipe: o app não limita. Se o edital definir um, entra como regra do convite.

## 14. Diferenças em relação aos tickets

Os tickets seguem esta especificação nos pontos abaixo:

- **#125:** a passagem usa uma só transação, no lugar de copiar, conferir e arquivar em etapas. Não existe estado intermediário a tratar.
- **#119 e #129:** a escolha do plano da jornada passa ao primeiro envio, na entrega 3.
- **#128:** a conta de mentor encerrada ainda consegue entrar, só para ver o aviso ou aceitar um novo convite. Sem isso, a reativação por convite seria impossível, porque o aceite exige sessão.
- **#120:** o dado pessoal que o mentor verá está em "Dados dos empreendedores", no Sumário. A Capa guarda só empresa e cliente.
- **#123 e #127:** entram os limites de envio por endereço e de convites pendentes por equipe.
