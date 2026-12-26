# Jornada Hard: envio, parecer e avanço

Terceira entrega da evolução do app. Situação: aprovada pelo usuário em 25/12/2026. Complementa a [especificação geral](2026-12-24-jornada-hard-design.md), seção 2.2, e a da [entrega 2](2026-12-24-jornada-hard-equipes-e-mentores.md), seção 9. Tickets: [#131](https://github.com/ayslans/criarce-plano-de-negocios/issues/131) a [#143](https://github.com/ayslans/criarce-plano-de-negocios/issues/143).

## 1. Intenção

A startup já trabalha em equipe e já tem um mentor. Falta a conversa entre os dois: enviar o documento, receber a orientação com prazo, ajustar e ver o avanço no mapa. O protótipo mostra esse percurso com dados no navegador. Esta entrega o leva ao app com servidor.

**Quem usa:** a equipe da startup, o mentor vinculado e a equipe do CriarCE, que registra a conclusão das fases sem documento.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- A startup envia o Plano de Negócios, e a edição fica pausada para toda a equipe até o parecer (E7, RF49 a RF55 e RF103 a RF105).
- O mentor lê a versão enviada e registra o parecer, com autoria, data e prazo (M3, M4, RF69 a RF75, RF109, RF110 e RF113).
- A startup lê o parecer completo e o histórico, e recebe um aviso sem o conteúdo (E8, RF56 a RF61, RF106 e RF107).
- O mapa mostra as fases concluídas, o próximo passo com o prazo e os selos (E9, RF62 a RF64 e RF108).
- A equipe do CriarCE registra a conclusão das fases sem documento (C3, RF111 e RF112).
- O ciclo não depende do tipo de documento, para que a entrega 4 o reutilize.

**Não objetivos**
- Documento de Requisitos, Levantamento Técnico e Lista de Compras (entrega 4). Nesta, o servidor aceita só o Plano de Negócios.
- Cancelar um envio, comentar por seção, avisar o mentor por e-mail e lembrar prazos.
- Pontos, comparação entre startups e bloqueio de fases.

**Antiobjetivos**
- O mentor avaliar um texto diferente do que a startup enviou.
- Um texto digitado se perder porque um colega enviou o documento.
- O mapa indicar como concluído algo que ninguém confirmou.
- O app prometer um e-mail que não será enviado.

## 3. Decisões

O usuário escolheu D1 a D4 em 25/12/2026. As demais são propostas deste documento.

| Nº | Assunto | Escolha | Motivo |
|---|---|---|---|
| D1 | Efeito do aceite do plano | **Conclui só a fase 2.** As fases 3, 4, 10 e 11 continuam ligadas ao plano, mas são confirmadas pelo CriarCE | Escolha do usuário. O DemoDay e as demais fases têm entregas além do plano |
| D2 | Fases sem documento | **A equipe do CriarCE registra a conclusão** e pode desfazê-la, com autoria e data | É o que o mapa já informa à startup |
| D3 | Correção depois do aceite | **O mentor reabre** com um novo parecer de ajustes. A fase 2 e o selo deixam de constar até o novo aceite | Um aceite por engano tem correção, e o histórico permanece |
| D4 | "Avaliação do consultor" e "Parecer do consultor" | **A edição sai.** O que já foi preenchido continua no relatório, só para leitura | O parecer do mentor passa a ser a única avaliação |
| D5 | Correção antes do novo envio | Em "Ajustes solicitados", o mentor pode registrar outro parecer de ajustes, com nova orientação ou prazo. Não pode aceitar | A startup pode ter mudado o texto, e o aceite valeria para algo que ele não leu |
| D6 | Prazo vencido | A tela informa a data, e a startup continua a ajustar e a enviar | O parecer orienta e nunca pune |
| D7 | Plano da jornada | A representante escolhe no primeiro envio, e a escolha não muda depois | Pareceres e fase tratam sempre do mesmo documento |
| D8 | Plano completo | Valem os quatro pontos de `verificarCompletude`. A fala da tela muda, porque hoje cita "todas as seções" | Mantém a exigência atual, sem dizer algo inexato |
| D9 | Quem envia | A representante de uma equipe com duas pessoas ou mais e com mentor vinculado | Aplica D2 e D4 da entrega 2 |
| D10 | Quem recebe o aviso | Todas as pessoas da equipe no momento do envio do e-mail | Todas podem fazer os ajustes |
| D11 | Fim do vínculo durante a avaliação | O documento continua em avaliação e passa ao próximo mentor, que lê também o histórico | A startup não precisa enviar de novo |
| D12 | Fase 5 | Aparece sem conclusão até a entrega 4 | O documento dela ainda não existe no app |
| D13 | Situações no mapa | "Concluída" e "Próximo passo". Nenhuma fase bloqueada | A startup trabalha na ordem que preferir |
| D14 | Missão | É o próximo passo, calculado dos documentos e prazos | Dispensa cadastro e nunca fica desatualizada |
| D15 | Selos | Um por fase concluída, calculado, com nome e texto (seção 7) | Reabrir um documento corrige o selo sozinho |

**Alcance de D4:** a mudança vale também no protótipo, para que as telas do plano sejam as mesmas nos dois.

## 4. Abordagens

### 4.1 A situação do documento

| Opção | Resumo | Decisão |
|---|---|---|
| **Calcular do último envio e do último parecer** | Duas tabelas só de inclusão. A situação é uma função delas | **Proposta**: não há como a situação divergir do histórico |
| Gravar a situação em uma coluna | Uma linha por documento, atualizada a cada transição | Descartada: dois lugares para manter iguais |
| Reusar o `status` do plano no banco | Novos valores em `entity_registry` | Descartada: mistura avaliação com a guarda do documento |

### 4.2 O aviso por e-mail

| Opção | Resumo | Decisão |
|---|---|---|
| **Fila no banco, lida pela própria API** | O parecer grava o evento na mesma transação. Uma tarefa em cada réplica lê a fila e envia | **Proposta**: tem novas tentativas e dispensa outro container |
| Fila com um serviço próprio | A mesma fila, lida por outro container | Descartada por ora: mais memória e mais um serviço para acompanhar |
| Enviar durante o pedido, como nos convites | Sem fila | Descartada: a demora do Resend chegaria ao mentor, e uma falha perderia o aviso |

## 5. O ciclo

```
Não iniciado → Em preenchimento → Em avaliação ──→ Aceito
                                    ↑      ↓          ↓
                             novo envio   Ajustes solicitados
```

| De | Para | Quem | Condição | Recusa |
|---|---|---|---|---|
| Em preenchimento | Em avaliação | Representante | D9, plano completo e versão atual | `sem_equipe`, `equipe_incompleta`, `sem_mentor`, `documento_incompleto`, `documento_alterado` |
| Ajustes solicitados | Em avaliação | Representante | As mesmas, com o mesmo plano | As mesmas, e `outro_plano` |
| Em avaliação | Aceito ou Ajustes solicitados | Mentor vinculado | Orientação, e prazo nos ajustes | `parecer_alterado`, `documento_alterado` |
| Ajustes solicitados | Ajustes solicitados | Mentor vinculado | Só ajustes (D5) | `aguarda_novo_envio`, ao tentar aceitar |
| Aceito | Aceito ou Ajustes solicitados | Mentor vinculado | Orientação, e prazo nos ajustes | `parecer_alterado` |

- Não iniciado: sem plano. Em preenchimento: com plano e sem envio. Os planos atuais não precisam de conversão.
- Enviar um documento em avaliação ou aceito recebe `documento_em_avaliacao` ou `documento_aceito`.
- Toda recusa de estado é 409 com `erro` e `motivo`, o formato atual do app. Falta de permissão é 403.
- O módulo do ciclo recebe o tipo como parâmetro. A rota aceita só `plano`, e os demais respondem 404.

### 5.1 A pausa

- Em avaliação ou aceito, nenhuma seção do plano da jornada é gravada, por qualquer pessoa. Os outros planos da equipe continuam livres.
- A linha do plano é a trava única. Envio, gravação de seção e parecer a travam antes de conferir a situação. Assim, toda gravação confirmada antes do envio está no texto avaliado, e toda gravação posterior é recusada.
- O envio informa a versão que a tela tinha, como as gravações já fazem. Se um colega gravou depois, a resposta é `documento_alterado`, e a tela pede nova conferência.
- Repetir, durante a pausa, uma gravação já confirmada devolve o resultado original.
- Os comandos `migrar`, `importar` e `copiar` respeitam a pausa.
- A gravação sem versão, aceita na entrega 2 para abas antigas, passa a ser recusada.

### 5.2 O fim da equipe

Desfazer a equipe devolve os documentos às pessoas em preenchimento, inclusive o aceito. Envios, pareceres e conclusões ficam guardados com a equipe encerrada e não passam à próxima. A confirmação da tela diz isso.

## 6. Telas

Os desenhos e os textos de cada estado estão no design system, em [`docs/design-system/`](../../design-system/README.md), atualizado antes do código (#134).

| Tela | O que muda |
|---|---|
| Meus documentos (`/planos`) | O plano da jornada mostra situação, prazo e a ação da vez. Os demais aparecem como rascunhos. O Ivo indica o primeiro, na ordem de E4.3 |
| Envio (`/documentos/plano/enviar`) | Com mais de um plano, a escolha vem antes, com o aviso de que ela é definitiva. Mostra o nome do mentor, a pausa e que "Dados dos empreendedores" também será lido |
| Envio indisponível | Diz o motivo e o próximo passo: criar a equipe, convidar um colega, aguardar o CriarCE indicar o mentor ou pedir à representante |
| Telas do plano | Faixa com a situação e campos só para leitura durante a pausa. "Sugerir com IA" some. O trecho que não entrou fica à vista, com a ação de copiar, e nunca é gravado sozinho depois |
| Parecer (`/documentos/plano/parecer`) | Texto completo do mentor, prazo por extenso, histórico e a fala do Ivo, que não o interpreta |
| Avaliações (`/mentor`) | Primeiro os que aguardam parecer, do envio mais antigo ao mais novo. Depois, ajustes por prazo e, por fim, aceitos |
| Avaliar (`/mentor/[startup]/plano`) | Documento só para leitura e formulário, como no protótipo. Durante os ajustes, só o histórico e a correção. O parecer por enviar continua ao trocar de tela, e fechar a página ou sair da conta pede confirmação (M3.8) |
| Startups (`/mentor/startups`) | Passa a mostrar as cinco situações e o prazo |
| Mapa (`/jornada`) | Próximo passo no alto, situação por fase e selos conquistados. Sem conquistas, não há lista vazia |
| Administração | Em cada startup, "Fases", com "Registrar conclusão" e "Desfazer", depois de confirmar o nome da startup e o da fase |

- **Fala de envio:** "O essencial do seu plano está preenchido, {nome}. Revise com calma e, quando quiser, envie para {mentor}."
- **Prazo vencido:** "O prazo era 15 de janeiro de 2027. Você ainda pode ajustar e enviar."
- **Relatório e etapa 6:** a etapa passa a se chamar "Relatório", sem a tela "Parecer", e sai do cálculo de progresso. No relatório, a avaliação e o parecer do consultor aparecem só quando houver conteúdo gravado.
- O texto de autoria usa o nome e "mentoria", sem supor o gênero.
- O Ivo não aparece na área do mentor, na administração nem em mensagens de erro.

## 7. Fases, próximo passo e selos

| Fase | Quem conclui | Selo | Texto da conquista |
|---|---|---|---|
| 1. Desenvolvimento de Hardware | CriarCE | Fundamentos de Hardware | Conheceu o caminho da concepção à fabricação. |
| 2. Descoberta do problema e do cliente | Aceite do Plano de Negócios | Problema e Cliente | Teve o Plano de Negócios aceito pela mentoria. |
| 3. Business Model Canvas | CriarCE | Modelo de Negócio | Organizou o modelo de negócio em um único quadro. |
| 4. Pesquisa e Benchmark | CriarCE | Olhar de Mercado | Comparou a solução com as que já existem. |
| 5. Levantamento de Requisitos | Documento da entrega 4 | Requisitos | Registrou o que o produto precisa fazer. |
| 6. Prova de Conceito | CriarCE | Prova de Conceito | Confirmou a viabilidade técnica com um protótipo. |
| 7. Design de Case e Mecânico | CriarCE | Forma e Mecânica | Desenvolveu a forma física do produto. |
| 8. Produto Mínimo Viável | CriarCE | Produto Validado | Validou a proposta de valor com quem vai usar. |
| 9. Propriedade Intelectual | CriarCE | Inovação Protegida | Cuidou da proteção do que desenvolveu. |
| 10. Retorno, fabricação e lançamento | CriarCE | Pronto para Lançar | Planejou viabilidade, montagem e entrada no mercado. |
| 11. DemoDay | CriarCE | DemoDay | Apresentou o produto à sociedade e a investidores. |

**Próximo passo, na ordem:** ver o parecer com prazo; continuar o plano em preenchimento; começar o plano; com o plano em avaliação ou aceito, a primeira fase ainda aberta que depende do CriarCE, com o texto "A equipe do CriarCE registra esta conclusão."

A tabela fica em um só lugar do servidor. O protótipo calcula o mesmo formato no navegador. Os nomes dos selos podem ser revistos pelo CriarCE sem mudar o código das regras.

## 8. Dados

Uma ou mais migrações, só com acréscimos.

| Tabela | Conteúdo |
|---|---|
| `entities.documento_envios` | Conta da equipe, tipo, documento, versão enviada, quem enviou e data |
| `entities.pareceres` | Conta da equipe, envio avaliado, resultado, prazo, mentor, data e envelope com a orientação e o nome do mentor naquele dia |
| `fase_conclusoes` | Equipe, fase, autoria e data da conclusão, e as do desfazer. Uma ativa por equipe e fase |

- As duas primeiras são só de inclusão, com `security.block_mutation`, e têm isolamento por conta ativo e forçado, como `entity_versions`. O envelope usa a chave da equipe.
- A leitura do mentor segue a seção 9 da entrega 2. Um papel de banco próprio, só de leitura, enxerga uma linha de `entity_versions` apenas quando ela é a do último envio, não há ajustes pedidos depois dele e o vínculo está ativo. A rota confere o mesmo por conta própria.
- `entity_versions` guarda as versões enviadas sem prazo. A limpeza prevista em #47 deve preservá-las.
- Envio e parecer passam por `executar`, na conta da equipe, com a autoria de quem agiu. A auditoria guarda só identificadores.
- O parecer confere o vínculo na própria transação. Se ele terminou antes, nada é gravado.

### 8.1 Avisos

- O evento guarda só o identificador do parecer. Os endereços são lidos na hora do envio.
- Cada réplica da API lê a fila a cada 30 segundos, reserva o evento, solta a conexão e só então chama o Resend, com uma chave estável por evento e pessoa. São cinco tentativas espaçadas, todas em menos de 24 horas, o tempo em que o Resend reconhece a chave repetida. Depois, o evento fica em `dead_letter`, com o código do erro.
- **Assunto:** "Há um parecer novo na Jornada Hard". **Corpo:** nome do documento e link para Meus documentos. Sem resultado, orientação, prazo, mentor ou startup.
- O aviso só existe com `RESEND_API_KEY` e `RESEND_FROM` definidos. Sem um dos dois, o parecer é registrado sem evento, e as telas não mencionam o e-mail. O remetente de teste do Resend entrega só ao dono da conta, e por isso não conta como configuração.

## 9. Rotas

| Rota | Quem | O que faz |
|---|---|---|
| `GET /api/documentos` | Startup | Situação, plano, envio, prazo, mentor, o que impede o envio e se há aviso por e-mail |
| `POST /api/documentos/{tipo}/envio` | Representante | Envia. Corpo: plano e versão lida |
| `GET /api/documentos/{tipo}/pareceres` | Startup | Histórico, do mais novo ao mais antigo |
| `GET /api/mentor/startups` | Mentor | Já existe. Ganha situação completa, data do envio e prazo, e alimenta também "Avaliações" |
| `GET /api/mentor/startups/{id}/documentos/{tipo}` | Mentor | Pareceres e, em avaliação ou aceito, o conteúdo |
| `POST /api/mentor/startups/{id}/documentos/{tipo}/pareceres` | Mentor | Registra o parecer. Corpo: resultado, orientação, prazo, o envio lido e o último parecer visto |
| `GET /api/jornada/avanco` | Startup | Fases, próximo passo, prazo e selos |
| `POST /api/administracao/startups/{id}/fases/{n}/concluir` e `/desfazer` | CriarCE | Registra ou desfaz. Fases 2 e 5 são recusadas |

- Envio e parecer exigem `Idempotency-Key`. Repetir concluir ou desfazer não muda nada.
- O último parecer visto evita dois registros sobre a mesma situação: o segundo recebe `parecer_alterado`. O envio lido evita um parecer sobre um texto que o mentor não viu: se a startup enviou de novo, a resposta é `documento_alterado`.
- Orientação: de 1 a 5.000 caracteres, sem contar espaços nas pontas. Prazo: a partir de hoje, no fuso de Fortaleza. Em "Aceito", o prazo não é gravado.
- Valem as regras de acesso da entrega 2: 401 sem sessão, 403 para o tipo errado, e a mesma recusa para startup inexistente e sem vínculo.
- A completude passa também para o Python, com casos gerados por `scripts/gerar-paridade.ts`, para que tela e servidor concordem.

## 10. Restrições

- Valem a seção 9 da especificação geral, a seção 10 da entrega 2 e os requisitos RNF01 a RNF15.
- Nenhuma dependência nova, em npm ou Python, e nenhum container novo.
- Documento, orientação, nome e e-mail nunca vão para log, auditoria ou fila.
- Uma operação não pede a segunda conexão enquanto segura a primeira.
- Exemplos e testes usam só dados fictícios. Os testes simulam o Resend.
- O protótipo segue sem servidor e reaproveita as mesmas telas, com um cliente local. Nele, o envio não exige equipe nem mentor vinculado, para que Marina percorra o ciclo inteiro (V1.3).

## 11. Critérios de aceite

1. Com o plano completo, a representante envia, e a situação passa a "Em avaliação" (E7.1, E7.4, RF49, RF52).
2. Sem equipe, com uma só pessoa, sem mentor, sem ser representante ou com pendências, a tela diz o motivo e o próximo passo, e o documento segue editável (E7.2, E7.5, E7.6, RF50, RF54, RF103).
3. Com 20 gravações e um envio simultâneos, o texto avaliado contém tudo o que foi confirmado antes, e nada muda depois (RF52).
4. Um colega que digitava durante o envio vê a pausa e mantém o próprio texto na tela (E7.8, RF105, RNF06).
5. O mentor lê a versão enviada e não tem rota que a altere. Uma consulta direta com o papel dele não devolve outra versão (M3.1, RF71).
6. Sem orientação, ou sem prazo nos ajustes, o parecer é recusado, com o campo indicado (M3.2, M3.3, RF72, RF73).
7. O parecer traz autoria e data do servidor, não muda depois de enviado, e a correção cria outro (M3.4, M3.5, E8.6, RF74, RF75).
8. Reabrir um plano aceito libera a edição e retira a fase 2 e o selo. Aceitar de novo os devolve (M3.6, RF109).
9. Com o fim do vínculo, o mentor perde a leitura no pedido seguinte, os pareceres permanecem, e o próximo mentor recebe o documento (C1.2, C2.2, RF82, RF84).
10. Cada pessoa da equipe recebe um só aviso por parecer, sem conteúdo. Uma falha do Resend não desfaz o parecer (E8.1, RF56).
11. O mapa mostra a fase 2 concluída pelo aceite, as demais só pelo CriarCE, o prazo junto do próximo passo e o texto de cada selo (E9.1 a E9.4, C3.1 a C3.3, RF62 a RF64, RF108, RF111, RF112).
12. Falha ao carregar nunca aparece como ausência de parecer ou de avanço (RNF06).
13. As telas funcionam por teclado, nos dois temas e em 360, 768, 1024 e 1440 px, e o protótipo mantém V1.1 a V1.8.
14. Depois do percurso, a busca em registros, auditoria, fila e e-mail simulado não encontra trecho de documento nem de parecer (RNF11).
15. Um teste percorre o ciclo com um segundo tipo de documento simulado, sem mudar as transições.

## 12. Ordem de construção

| Parte | Conteúdo | Tickets |
|---|---|---|
| 0. Design system | Regras, histórias, requisitos e desenhos | 132 a 134 |
| 1. Envio e pausa | Ciclo no servidor, envio e pausa nas telas | 135 e 136 |
| 2. Parecer | Registro, aviso, área do mentor e leitura pela startup | 137 a 140 |
| 3. Avanço | Conclusões, mapa, selos e validação | 141 a 143 |

Cada parte tem o seu PR, e a `main` funciona ao fim de cada uma. Na parte 1, o envio só aparece no app com servidor quando a parte 2 chegar, para que nenhum plano fique em avaliação sem quem possa responder.

**Passagem entre entregas.** Em 25/12/2026, o usuário pediu para seguir com as próximas fases e testar depois a configuração de e-mail. O código desta entrega começa com a aprovação deste documento. Ficam pendentes da entrega 2 a validação pelo CriarCE e o teste de um convite real por e-mail.

## 13. Em aberto, sem impedir esta entrega

- Hospedagem e domínio de envio. Sem eles, o ciclo funciona neste computador, e nenhum aviso sai.
- Lista oficial de entregáveis por fase, se o CriarCE quiser concluir outras fases por documento.
- Aviso ao mentor sobre documento recebido.

## 14. Diferenças em relação aos tickets

- **#132 e #133:** o aceite conclui só a fase 2, em vez de 2, 3, 4 e 10.
- **#135:** a situação é calculada, e não gravada. A recusa usa `motivo`, como o resto do app, e o envio informa a versão do plano no lugar de `atualizadoEm`.
- **#137:** a lista do mentor amplia `GET /api/mentor/startups`, no lugar de uma rota nova.
- **#138:** a própria API lê a fila, sem um serviço no Compose, e o aviso exige também `RESEND_FROM`.
- **#139:** o endereço da avaliação leva a startup e o tipo.
- **#51:** "a avaliação do consultor é gravada no plano" deixa de valer, por D4.
