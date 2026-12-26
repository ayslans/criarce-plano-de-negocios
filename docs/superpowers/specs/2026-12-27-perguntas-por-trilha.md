# Jornada Hard: perguntas de cada trilha

Quinta entrega da evolução do app, fase 14. Situação: proposta, aguarda o CriarCE. Nenhuma decisão está aprovada. Complementa a [especificação geral](2026-12-24-jornada-hard-design.md), seções 2, 3, 6.2 e 12. Tickets: [#155](https://github.com/ayslans/criarce-plano-de-negocios/issues/155) a [#161](https://github.com/ayslans/criarce-plano-de-negocios/issues/161).

## 1. Intenção

A startup escolhe a trilha desde a entrega 1, mas responde às mesmas perguntas em qualquer uma. Nesta entrega, cada trilha passa a ter perguntas próprias, para que a startup trate do que importa no momento dela. Trocar de trilha nunca apaga respostas.

**Quem usa:** a equipe da startup, que responde, e o mentor vinculado, que lê as respostas no documento enviado.

## 2. Objetivos, não objetivos e antiobjetivos

**Objetivos**
- Na trilha Ideação e Desenvolvimento, perguntas sobre problema, solução e protótipo (E12.1, RF34).
- Na trilha Operação e Tração, perguntas sobre clientes, receita e escala (E12.2, RF35).
- Ir de uma trilha a outra e voltar mostra as respostas de cada uma como foram gravadas (E2.4, RF18).
- Tela e servidor aceitam e recusam as mesmas respostas (RNF10).
- Perfil e trilha ficam fora do que vai para a IA (RNF12).

**Não objetivos**
- Redigir perguntas, alternativas ou régua. Elas vêm do CriarCE (seção 9).
- Nota calculada pelo app (D9).
- IA para avaliar respostas ou aplicar a régua.
- Novo desenho das telas do plano (entrega 6).

**Antiobjetivos**
- Apagar ou esconder de vez a resposta de uma trilha quando a startup troca de trilha.
- Mudar o conteúdo de um documento já enviado ou aceito.
- Publicar no app um texto que o CriarCE não entregou, ou copiar o texto do formulário do BNDES Garagem.
- Impedir quem ainda não tem trilha de usar as demais seções do plano.

## 3. Temas fixados pela proposta

| Trilha | Valor gravado | Temas |
|---|---|---|
| Ideação e Desenvolvimento | `ideacao` | Problema, solução e protótipo |
| Operação e Tração | `tracao` | Clientes, receita e escala |

Os temas vêm da proposta e das histórias E12.1 e E12.2. Quantas perguntas cada tema tem, e o texto de cada uma, dependem do questionário do CriarCE.

## 4. O que o código já faz

| Ponto | Onde | Consequência |
|---|---|---|
| A trilha fica na jornada, cifrada, e só sai por `GET /api/jornada` | `src/features/jornada/tipos.ts`, `backend/src/criarce/jornada/schema.py` | A tela de perguntas lê a trilha da jornada, e não do plano |
| Em equipe, a trilha é da equipe e pode ser nula | `DadosDaEquipe` em `backend/src/criarce/jornada/schema.py` | Uma equipe pode chegar ao envio sem trilha |
| O plano é gravado por seção, e a gravação substitui a seção inteira | `secaoSchemas` em `src/features/plano/schema.ts`, `SECOES` em `backend/src/criarce/planos/schema.py` | Uma seção nova com as duas trilhas precisa gravar sempre os dois objetos |
| A conta pode ter vários planos. Depois do primeiro envio, vale o plano da jornada | `planoId` em `src/features/documentos/tipos.ts` | Cada plano guarda as próprias respostas |
| O envio grava a versão do documento enviada | `versao` em `backend/src/criarce/documentos/ciclo.py` | O mentor lê sempre o conteúdo enviado, sem a trilha |
| O envio exige o plano completo | `pendencias` em `backend/src/criarce/documentos/repositorio.py`, `verificarCompletude` em `src/features/plano/completude.ts` | Pergunta obrigatória passa a contar para o envio, nos dois lados |
| A IA só recebe o que está em `BLOCOS`, mais resumo e setor, com dados pessoais ocultados. Dados financeiros ficam em `EXCLUIDOS` | `src/features/assistente/blocos.ts`, `backend/src/criarce/ia/contexto.py` | Cada pergunta entra ou não no catálogo, uma a uma |
| O consentimento descreve o que é enviado e tem versão | `VERSAO_CONSENTIMENTO` em `blocos.ts`, texto em `DialogoAssistente.tsx` | Mudar o que é enviado exige texto e versão novos |

## 5. Decisões

Todas são **Recomendação, aguarda o CriarCE**. A numeração segue a lista da [#156](https://github.com/ayslans/criarce-plano-de-negocios/issues/156).

### D1. Temas e especificação própria

**Recomendação, aguarda o CriarCE.**

| Opção | Resumo |
|---|---|
| **Só os temas da proposta** | Problema, solução e protótipo; clientes, receita e escala |
| Temas acrescentados pela equipe técnica | Outros temas julgados úteis |

**Recomendação:** só os temas da proposta, nesta especificação. **Motivo:** são os que RF34 e RF35 pedem. Um tema novo é mudança de requisito, e cabe ao CriarCE.

### D2. Origem do questionário

**Recomendação, aguarda o CriarCE.**

| Opção | Resumo |
|---|---|
| **O CriarCE entrega o questionário** | Texto, ajuda, tipo, alternativas, limites, obrigatoriedade e régua |
| A equipe técnica redige e o CriarCE aprova | Rascunho para revisão |
| Usar o texto do formulário do BNDES Garagem | Cópia do formulário oficial |

**Recomendação:** o CriarCE entrega, pelo pedido da seção 9. **Motivo:** a #156 veda redigir as perguntas e copiar o formulário do BNDES. O conteúdo é pedagógico e é avaliado pelo CriarCE. Até a entrega, #158 fica bloqueado (seção 8).

### D3. Onde ficam as perguntas

**Recomendação, aguarda o CriarCE.**

| Opção | Resumo | Custo |
|---|---|---|
| **A. Seção do Plano de Negócios** | Uma seção nova do plano, com um objeto para `ideacao` e outro para `tracao` | Herda gravação por seção, cifra, isolamento, envio, parecer, PDF e paridade |
| B. Documento próprio | Um quinto documento, uma resposta por startup | Exige situação, envio, parecer, cartão em Meus documentos e PDF novos |
| C. Seções no Documento de Requisitos e no Levantamento Técnico | As perguntas divididas entre os dois | Mistura o momento do negócio com conteúdo técnico, e o aceite do Levantamento não conclui fase (D3 da entrega 4) |

**Recomendação:** opção A. **Motivo:** a especificação geral, seção 3, fala em "mudar as perguntas do plano conforme a trilha". A guarda, o ciclo de envio e a paridade do plano já existem (seção 4). Com vários planos, cada plano tem as próprias respostas, e o plano da jornada é o que vai ao mentor.

### D4. Respostas da trilha anterior

**Recomendação, aguarda o CriarCE.**

| Opção | Resumo |
|---|---|
| **Guardar e ocultar** | A tela mostra só a trilha atual. A outra fica gravada e volta com a trilha |
| Guardar e mostrar só para leitura | A outra trilha aparece abaixo, sem edição |
| Mostrar as duas editáveis | As duas trilhas na mesma tela |

Em nenhuma opção há exclusão.

**Recomendação:** guardar e ocultar. A trilha oculta fica fora da lista do que falta, da conferência do envio, do PDF e da leitura do mentor. Ela reaparece como estava quando a trilha volta. **Motivo:** atende E2.4 e RF18 sem ruído na tela. Mostrar as duas faria a startup responder a uma trilha que não é a dela, e contaria perguntas que não se aplicam.

### D5. Troca de trilha com documento em avaliação ou aceito

**Recomendação, aguarda o CriarCE.**

| Opção | Resumo |
|---|---|
| **O documento mantém a trilha do envio** | Enviado ou aceito, mostra a trilha com que foi enviado. A nova trilha vale nos editáveis |
| O documento passa a mostrar a trilha atual | Um documento aceito mudaria de conteúdo visível |
| A troca fica bloqueada | Enquanto houver documento em avaliação ou aceito |

**Recomendação:** o documento enviado ou aceito mantém a trilha do envio. Com ajustes solicitados, a edição reabre com a trilha atual, e o novo envio grava a trilha dele. **Motivo:** o mentor avalia um conteúdo estável (especificação geral, seção 2.2), e o aceito fica só para leitura. Bloquear a troca contraria a tela de trilha, que promete troca sem perda. **Consequência para #158:** o conteúdo do plano não traz a trilha. O servidor grava a trilha da jornada junto do envio, lida no próprio servidor, como já faz com a versão. O campo de trilha continua fora da gravação das seções.

### D6. Sem trilha ou com plano antigo

**Recomendação, aguarda o CriarCE.**

**Recomendação:**
- Sem trilha, a tela de perguntas mostra um convite com link para `/jornada/trilha`. As demais seções seguem livres, e `/planos` continua sem exigir perfil.
- Sem trilha, as perguntas não contam no que falta nem no envio.
- Plano gravado antes desta entrega abre com a seção vazia, sem erro e sem perder conteúdo.
- Documento enviado ou aceito antes desta entrega não tem trilha gravada no envio. Ele aparece como foi enviado, sem a seção de perguntas.

**Motivo:** a especificação geral, seção 3, proíbe impedir quem já usa o app de chegar aos planos. **Ponto para o CriarCE:** uma equipe pode enviar sem trilha, porque a trilha da equipe pode ser nula. Se o CriarCE quiser exigir a trilha no envio, isso vira um impedimento novo, com texto próprio.

### D7. Ajuda da IA e RNF12

**Recomendação, aguarda o CriarCE.**

O tema da seção enviada permite deduzir a trilha, mesmo sem o campo: quem pede ajuda sobre o protótipo está, quase sempre, em Ideação.

| Opção | Resumo |
|---|---|
| **Blocos por tema, sem o nome da trilha** | A IA recebe só o tema da pergunta, como hoje recebe a seção |
| Sem IA nessas perguntas | As perguntas aparecem sem "Sugerir com IA" |

**Recomendação:** um bloco por tema em `BLOCOS`, com título, finalidade e id sem o nome da trilha. O pedido continua só com `bloco` e `rascunho`. O texto do consentimento passa a citar as perguntas do momento da startup, com `VERSAO_CONSENTIMENTO` nova. **Motivo:** RNF12 trata do campo de perfil e de trilha, que continua fora. A dedução pelo tema é a mesma que já ocorre nas seções do plano. A nota no consentimento deixa isso claro para quem aceita. Se o CriarCE preferir a outra opção, #160 é fechado sem código.

### D8. Respostas de receita

**Recomendação, aguarda o CriarCE.**

**Recomendação:** nenhuma pergunta de receita entra no catálogo da IA. A regra vale também para qualquer pergunta, de qualquer tema, cuja resposta traga valor financeiro, nome de cliente ou dado pessoal. Essas perguntas entram em `EXCLUIDOS`, ao lado dos campos financeiros de hoje. **Motivo:** o app não envia dados financeiros à IA (`EXCLUIDOS` em `blocos.ts`) e oculta valores em reais antes do envio. Clientes e escala podem trazer números e nomes, por isso a marcação é por pergunta, e o pedido da seção 9 pede essa informação.

### D9. Uso da régua

**Recomendação, aguarda o CriarCE.**

| Opção | Resumo |
|---|---|
| **Orientação ao mentor, sem nota** | A régua aparece ao mentor como texto de apoio na avaliação |
| Nota registrada no parecer | O mentor marca uma nota por critério, gravada com o parecer |
| Fora do app | O CriarCE usa a régua nos próprios materiais |

**Recomendação:** orientação ao mentor, sem nota calculada pelo app. **Motivo:** o parecer de hoje traz resultado, orientação e prazo (especificação geral, seção 2.2), e uma nota exigiria campos, regras e paridade novos. A nota no parecer fica como evolução, se o CriarCE pedir. **Ponto para o CriarCE:** o repositório e o protótipo são públicos. Uma régua dentro do app pode ser lida por qualquer pessoa. Se ela for reservada, a opção é "fora do app".

## 6. Regras que valem em qualquer decisão

- Cada pergunta tem um id estável, sem o nome da trilha quando entrar no catálogo da IA.
- As alternativas de múltipla escolha viram listas fechadas em Zod e Pydantic, conferidas por `scripts/gerar-paridade.ts`. Mudar uma alternativa depois de publicada exige tratar as respostas já gravadas.
- Gravar uma trilha nunca altera a outra. A gravação leva sempre os dois objetos.
- As respostas ficam cifradas e fora de log, auditoria e e-mail (RNF09, RNF11).
- Textos em português do Brasil, sem travessão. Exemplos e testes usam só dados fictícios.

## 7. O que cada ticket precisa desta especificação

| Ticket | Precisa de |
|---|---|
| [#157](https://github.com/ayslans/criarce-plano-de-negocios/issues/157) Desenho | D3 para o lugar da tela, D4 e D6 para os estados sem trilha, Ideação, Tração e só leitura, D5 para o documento enviado. Do questionário, os tipos de resposta, para saber se o Campo ganha múltipla escolha. A confirmação da troca de trilha (E2.4) é decisão do desenho |
| [#158](https://github.com/ayslans/criarce-plano-de-negocios/issues/158) Dados | D3 para a seção, D5 para a trilha gravada no envio, D6 para o plano antigo, e o questionário completo: ids, tipos, alternativas, limites e obrigatoriedade. **Bloqueado até o questionário** |
| [#159](https://github.com/ayslans/criarce-plano-de-negocios/issues/159) Telas | D4 para o que falta e o relatório, D5 para a trilha do documento enviado, D6 para o convite, e os textos de ajuda "(i)" do CriarCE |
| [#160](https://github.com/ayslans/criarce-plano-de-negocios/issues/160) IA | D7 para oferecer ou não a IA, D8 para as exclusões e a marcação de cada pergunta no questionário |
| [#161](https://github.com/ayslans/criarce-plano-de-negocios/issues/161) Validação | Os critérios da seção 10 e as decisões aprovadas, para conferir o percurso |

## 8. Em aberto

- **Questionário do CriarCE.** Bloqueio declarado de #158 e, por consequência, de #159 a #161. Sem ele, nenhuma pergunta entra no código, no protótipo ou no design system. A prévia de #157 pode usar perguntas marcadas como exemplo de formato.
- Aprovação das decisões D1 a D9.
- Se a régua pode ficar em repositório público (D9).
- Se o envio exige trilha (D6).
- Passo de confirmação na troca de trilha, que E2.4 cita (#157).
- Posição da tela de perguntas entre as telas do plano (#157).

## 9. Pedido ao CriarCE

Texto pronto para enviar.

> **Assunto:** Perguntas de cada trilha da Jornada Hard
>
> Olá, equipe do CriarCE.
>
> A próxima etapa da Jornada Hard apresenta perguntas próprias para cada trilha. Na trilha Ideação e Desenvolvimento, as perguntas tratam de problema, solução e protótipo. Na trilha Operação e Tração, de clientes, receita e escala. Esses temas vêm da proposta. Para construir a tela, precisamos do questionário de vocês, porque não redigimos as perguntas nem usamos o texto do formulário do BNDES Garagem.
>
> **1. Para cada pergunta, pedimos:**
>
> | Item | O que informar |
> |---|---|
> | Trilha e tema | Por exemplo, "Ideação, protótipo" |
> | Texto da pergunta | Como deve aparecer na tela |
> | Ajuda "(i)" | Para que serve a pergunta e como responder. Um exemplo de resposta é bem-vindo, desde que fictício |
> | Tipo de resposta | Texto curto, texto longo, número, uma alternativa ou várias alternativas |
> | Alternativas | A lista completa, quando houver. Diga se existe a opção "Outro" com texto livre |
> | Limites | Tamanho máximo do texto, ou valor mínimo e máximo do número |
> | Obrigatória | Sim ou não. A pergunta obrigatória precisa estar respondida para o envio ao mentor |
> | Ajuda da IA | Se a resposta pode trazer valores em reais, nomes de clientes ou outros dados pessoais. Nesses casos, a pergunta fica sem a sugestão da IA |
>
> Exemplo de formato, sem conteúdo real: "Trilha: Ideação. Tema: problema. Pergunta: [texto]. Ajuda: [texto]. Tipo: texto longo. Limite: 2.000 caracteres. Obrigatória: sim. Pode trazer dado pessoal ou financeiro: não."
>
> Depois de publicadas, as alternativas devem mudar o mínimo possível. Uma mudança exige cuidar das respostas que as startups já gravaram.
>
> **2. Sobre a régua de avaliação, pedimos:**
> - os critérios e o que caracteriza cada nível;
> - se ela vale por pergunta, por tema ou pela trilha inteira;
> - como ela será usada: como orientação ao mentor, como nota registrada no parecer ou só fora do app;
> - se ela pode ser pública. O código do app e o protótipo ficam abertos na internet, e um texto dentro do app pode ser lido por qualquer pessoa.
>
> Nossa recomendação é usar a régua como orientação ao mentor, sem nota calculada pelo app.
>
> **3. Decisões que pedem a aprovação de vocês:**
> 1. Os temas de cada trilha são só os da proposta.
> 2. O questionário vem do CriarCE.
> 3. As perguntas ficam dentro do Plano de Negócios. Assim, elas seguem o mesmo envio, parecer e PDF que vocês já conhecem.
> 4. Ao trocar de trilha, as respostas da trilha anterior ficam guardadas e escondidas. Elas voltam como estavam se a startup retornar à trilha. Nada é apagado.
> 5. Um plano já enviado ou aceito continua mostrando a trilha com que foi enviado. A nova trilha vale a partir do próximo envio.
> 6. Quem ainda não escolheu a trilha recebe um convite para escolher e continua usando as demais partes do plano. Pedimos que digam se o envio ao mentor deve exigir a trilha escolhida.
> 7. A IA pode sugerir respostas, recebendo só o tema da pergunta, nunca o nome da trilha nem o perfil. O texto de autorização da IA passa a dizer isso.
> 8. Perguntas sobre receita, valores ou dados de pessoas ficam sem sugestão da IA.
> 9. A régua orienta o mentor, e o app não calcula nota.
>
> Para cada item, basta responder "de acordo" ou indicar o que preferem.
>
> Obrigado.

## 10. Critérios de aceite

1. Na trilha Ideação e Desenvolvimento, só aparecem as perguntas de problema, solução e protótipo (E12.1, RF34).
2. Na trilha Operação e Tração, só aparecem as perguntas de clientes, receita e escala (E12.2, RF35).
3. Gravar as respostas de uma trilha mantém as da outra. Trocar de trilha e voltar mostra as respostas como estavam (E2.4, RF18, D4).
4. A trilha oculta não conta no que falta, no envio, no PDF nem na leitura do mentor (D4).
5. Plano gravado antes desta entrega abre sem erro e sem perder conteúdo (RF18, D6).
6. Documento em avaliação ou aceito mostra a trilha do envio, só para leitura, mesmo depois da troca de trilha (D5).
7. Sem trilha, a tela mostra o convite, e as demais seções seguem livres (D6).
8. Zod e Pydantic aceitam e recusam as mesmas respostas, com a paridade regerada sem diferença (RNF10).
9. O conteúdo montado para a IA não traz perfil, nome de trilha, resposta de receita nem pergunta marcada com dado pessoal ou financeiro (RNF12, D7, D8).
10. As respostas não aparecem em log, auditoria nem e-mail (RNF11).
11. As perguntas, alternativas, ajudas e régua publicadas são as entregues pelo CriarCE, sem dados de pessoas ou startups reais (D2).
12. O app não calcula nota pela régua (D9).
