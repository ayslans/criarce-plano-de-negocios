# Operação do CriarCE

Guia de configuração, banco, containers, backup e restauração. A visão geral do projeto está no [README](../README.md).

- [Login com Google](#login-com-google)
- [Administrador do CriarCE](#administrador-do-criarce)
- [Mentores e vínculos](#mentores-e-vínculos)
- [Login com e-mail](#login-com-e-mail)
- [Banco de dados](#banco-de-dados)
- [Equipes](#equipes)
- [Containers](#containers)
- [Sugestões de IA](#sugestões-de-ia)

## Login com Google

Cada pessoa entra com a conta Google e vê só os planos da própria conta ou, se participar de uma [equipe](#equipes), os da equipe. A sessão dura 7 dias. O tipo da conta (startup, mentor ou CriarCE) define a área que se abre depois da entrada, e o servidor o confere a cada pedido. **Um [mentor](#mentores-e-vínculos) vê só as startups vinculadas a ele, a situação do plano e a versão enviada para avaliação**. O texto em edição continua só com a equipe.

A API confere as variáveis ao iniciar e, se faltar alguma, encerra citando o nome dela. O Next.js só usa `APP_FRONTEND_URL` e o endereço da API (`API_URL`), e não recebe segredos:

| Variável | Valor |
| --- | --- |
| `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` | Credencial criada no Google Cloud (passos abaixo) |
| `GOOGLE_REDIRECT_URI` | `<origem do app>/auth/google/callback`, igual à cadastrada no Google |
| `APP_FRONTEND_URL` | Endereço do app. Só a origem é usada (o caminho, como `/planos`, é ignorado): depois de entrar, a pessoa vai para `<origem do app>/jornada` |
| `DATABASE_URL` | PostgreSQL com as migrações aplicadas, com o login `criarce_app` e sem senha na URL |
| `SESSION_SECRET` | Ao menos 32 caracteres; assina o cookie temporário do login |

`GOOGLE_REDIRECT_URI` e `APP_FRONTEND_URL` precisam ter a mesma origem e ser `https`; `http` só é aceito em `localhost`. Na `DATABASE_URL`, codifique os caracteres especiais da senha (`#` vira `%23`). Gere o `SESSION_SECRET` com `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. No `npm run dev` as variáveis ficam no `.env.local`; na stack Docker, no `.env`. O `.env.example` traz o modelo dos dois.

**Criando a credencial no Google Cloud**

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie ou escolha um projeto.
2. Em **APIs e serviços > Tela de permissão OAuth**, informe o nome do app e o e-mail de suporte e escolha o público **Externo**. Os escopos usados são `openid`, `email` e `profile`.
3. Enquanto o app estiver em teste, cadastre em **Usuários de teste** as contas que vão entrar.
4. Em **Credenciais > Criar credenciais > ID do cliente OAuth**, escolha **Aplicativo da Web**.
5. Em **URIs de redirecionamento autorizados**, cadastre as que for usar: `http://localhost:3000/auth/google/callback` (`npm run dev`), `http://localhost:8080/auth/google/callback` (stack Docker) e a do endereço público.
6. Copie o ID e a chave secreta do cliente para as variáveis. Nunca os envie ao repositório.

**Planos sem dono.** São os anteriores ao login, os importados por `npm run db:importar` sem e-mail e os criados com o login desativado. Eles continuam no banco e não aparecem para ninguém que entre com login. Para dar um deles a quem já entrou ao menos uma vez:

```powershell
npm run db:vincular -- pessoa@exemplo.com ID_DO_PLANO
```

O comando responde `Plano vinculado.` ou explica por que não concluiu. Na stack Docker, rode-o no container: `docker compose run --rm migrar python -m criarce.operacao vincular pessoa@exemplo.com ID_DO_PLANO`.

O id é o nome do arquivo `.json` importado ou o trecho depois de `/planos/` no endereço do plano. Os anteriores ao login continuam nas tabelas antigas e podem ser listados em SQL; a lista não muda depois do vínculo:

```sql
select id, nome, empresa from planos where usuario_id is null order by atualizado_em desc;
```

**Histórico de alterações.** Cada login gera um hash de sessão, ligado ao UUID da pessoa. Criar um plano ou salvar uma parte dele registra em `ledger.transactions` a operação, a parte alterada, o horário e o hash da sessão. Ao entrar de novo, a pessoa encontra os mesmos planos, e as mudanças seguintes levam o hash novo. Para consultar as alterações de uma pessoa:

```sql
select t.created_at, t.operation, t.payload_delta->>'secao' as secao, t.entity_id, left(t.actor_id, 12) as sessao
from ledger.transactions t join sessoes s on s.token_hash = t.actor_id join users u on u.id = s.user_id
where u.email = lower('pessoa@exemplo.com') and t.status = 'committed' order by t.created_at desc;
```

`entity_id` identifica o plano no banco. O id que aparece no endereço fica só no conteúdo cifrado, então não serve de filtro em SQL. Quando o plano vai para uma [equipe](#equipes), o `entity_id` muda, e o endereço só muda se o id já estiver em uso nela. Importação, conversão, vínculo e gravações com o login desativado são registrados sem sessão e não entram nesta consulta. O conteúdo de cada versão fica cifrado em `entities.entity_versions`; ainda não há tela para voltar a uma versão anterior.

## Administrador do CriarCE

Só este comando define quem administra o CriarCE; não há tela para isso. Para o primeiro administrador:

1. A pessoa entra no app uma vez, por Google ou e-mail, com um endereço sem planos.
2. Com a `DATABASE_URL` de superusuário e a mesma pasta de chaves da API, rode:

```powershell
npm run db:administrador -- pessoa@exemplo.com
```

Na stack Docker: `docker compose run --rm migrar python -m criarce.operacao administrador pessoa@exemplo.com`.

Uma conta com planos ou de mentor não vira administradora: use outro e-mail. Para retirar o acesso, acrescente `--retirar`: a conta volta a ser de startup, e as sessões abertas são encerradas.

## Mentores e vínculos

Quem administra o CriarCE convida mentores e define quem acompanha cada startup em `/administracao`. Uma startup aparece ali depois de criar a [equipe](#equipes) e tem um mentor por vez.

**Trocar o mentor de uma startup.** Escolha **Encerrar vínculo** na linha da startup e depois vincule a outra pessoa. O mentor anterior perde a visão daquela startup no pedido seguinte, mesmo com a tela aberta.

**Encerrar o acesso de um mentor.** Terminam juntos, ou nada muda se houver falha: as sessões abertas, todos os vínculos e o convite em aberto para o mesmo e-mail. A pessoa ainda consegue entrar, mas só vê que a conta não está ativa. Para ela voltar, envie um novo convite: o aceite reativa o acesso, e os vínculos precisam ser criados de novo.

**Durante uma avaliação.** Se o vínculo terminar com um plano em avaliação, ele continua assim, e os pareceres já registrados permanecem. O próximo mentor vinculado recebe o mesmo documento, com o histórico. Vincule-o logo: até o parecer dele, a equipe não edita o plano.

**Registrar a conclusão de uma fase.** Escolha **Fases** na linha da startup. As fases 2 e 5 são concluídas pelo aceite do documento de cada uma. As outras nove são registradas ali e aparecem no mapa da startup com o selo. **Desfazer** devolve a fase para em aberto.

Nenhuma linha é apagada: `fase_conclusoes` guarda quem registrou e quem desfez cada conclusão, e quando. `vinculos` guarda quem criou e quem encerrou cada vínculo, e quando. Se a equipe for desfeita, o vínculo termina com ela.

## Login com e-mail

Opção ao lado do Google: a pessoa entra com e-mail e senha ou com um código de 6 números enviado pelo [Resend](https://resend.com). No primeiro acesso por código a conta é criada. Para criar, trocar ou recuperar a senha, ela escolhe **Criar ou trocar senha**, confirma o e-mail com o código e define a senha. Quem usa o mesmo e-mail no Google, na senha e no código entra na mesma conta e vê os mesmos planos.

| Variável | Valor |
| --- | --- |
| `RESEND_API_KEY` | Chave criada em **API Keys** no Resend. Sem ela, a entrada oferece só o Google, e o envio de convites a mentores e colegas fica inativo |
| `RESEND_FROM` | Remetente, como `CriarCE <acesso@seudominio.com>`. Padrão: `CriarCE <onboarding@resend.dev>` |

O remetente padrão serve só para teste: o Resend entrega apenas ao e-mail da própria conta. Para enviar a outras pessoas, verifique um domínio em **Domains** e defina `RESEND_FROM` com um endereço dele. As variáveis do [login com Google](#login-com-google) continuam obrigatórias.

Com as duas variáveis definidas, e um remetente que não seja o de teste (`@resend.dev`), cada pessoa da equipe recebe um e-mail quando chega um parecer do mentor. Ele traz o nome do documento e o link para Meus documentos, sem o conteúdo. A própria API lê a fila `ledger.outbox_events` a cada 30 segundos e faz até cinco tentativas, a última em cerca de 7 horas. Um aviso que não pôde ser enviado fica na fila com o código do Resend, para consulta no pgAdmin:

```sql
select created_at, attempts, last_error from ledger.outbox_events where status = 'dead_letter' order by created_at;
```

O código vale por 10 minutos, funciona uma vez e aceita até 5 tentativas. Cada e-mail recebe no máximo um código por minuto e 5 por hora. O banco guarda só o HMAC do código. Na stack Docker, o Nginx também limita por endereço IP os pedidos de login e os de consultar e aceitar convites, somados: 30 por minuto, com rajada de 20. Atrás de outro proxy, todos chegariam com o mesmo endereço; nesse caso, aplique o limite no proxy externo.

A senha tem de 8 a 128 caracteres, e o banco guarda só o hash (scrypt, com sal por pessoa). Depois de 10 tentativas sem acerto, a entrada com senha daquela conta para por 15 minutos; o código e o Google continuam funcionando. Trocar a senha encerra as sessões abertas da pessoa.

## Banco de dados

A API grava os planos em PostgreSQL e não inicia sem `DATABASE_URL`, mesmo com `AUTH_DESATIVADA=1`. Os passos para subir o banco local estão em [Começando](../README.md#primeiros-passos).

**Qual `DATABASE_URL` cada comando usa**

| Comando | Login na URL | Onde a variável fica |
| --- | --- | --- |
| `npm run dev:api` | `criarce_app`, sem senha: `postgres://criarce_app@localhost:5432/criarce` | `.env.local` |
| `npm run db:migrar`, `db:importar`, `db:vincular`, `db:administrador` e `db:desfazer-equipe` | Superusuário: `postgres://criarce:criarce@localhost:5432/criarce` | Terminal, porque eles não leem o `.env.local` |
| Containers `api` e `migrar` | `criarce_app` na `api` e superusuário no `migrar` | Definidas pelo `docker-compose.yml` |
| `npm run dev` | Não usa | |

A API lê a senha do `criarce_app` na pasta de chaves. Só os comandos de operação usam o superusuário, porque criam papéis de acesso e atravessam contas.

Em um banco novo, e sempre que atualizar o app, rode `npm run db:migrar` antes de iniciar a API; sem as tabelas e a chave da versão ela responde com erro. Na stack Docker isso é automático. O container `migrar` usa a imagem da API e roda os mesmos comandos:

| Local | Na stack Docker |
| --- | --- |
| `npm run db:migrar` | `docker compose run --rm migrar python -m criarce.operacao migrar` |
| `npm run db:importar -- [e-mail]` | `docker compose run --rm -v "$PWD/data/plans:/app/data/plans:ro" migrar python -m criarce.operacao importar [e-mail]` |
| `npm run db:vincular -- <e-mail> <id>` | `docker compose run --rm migrar python -m criarce.operacao vincular <e-mail> <id>` |
| `npm run db:administrador -- <e-mail> [--retirar]` | `docker compose run --rm migrar python -m criarce.operacao administrador <e-mail> [--retirar]` |
| `npm run db:desfazer-equipe -- <e-mail>` | `docker compose run --rm migrar python -m criarce.operacao desfazer-equipe <e-mail>` |

Se o banco estiver fora do ar, a API responde 503 com uma mensagem clara.

**Chaves.** Os planos, o perfil e a trilha ficam cifrados no banco. `npm run db:migrar` cria a pasta `data/chaves` (fora do Git; mude com `CHAVES_DIR`) com dois arquivos:
- `mestra` abre todos os planos, perfis e trilhas. **Sem ela, os planos, o perfil e a trilha de cada conta ficam ilegíveis, e não há como recuperá-la.** O `db:migrar` nunca a substitui: se o arquivo faltar ou for de outro banco, ele para e pede o backup. Em um banco que ainda não registrou nenhuma chave, usa o arquivo existente ou cria um.
- `senha-app` é a senha do `criarce_app`, o login sem superusuário com que a API entra no banco.

Use uma única pasta de chaves por servidor PostgreSQL. O `criarce_app` vale para o servidor inteiro, então dois bancos com pastas diferentes trocam a senha um do outro. Veja em [Containers](#containers) como fazer backup, esteja a pasta em `data/chaves` ou no volume da stack, e como usar o banco da stack no `npm run dev`.

**O que o `db:migrar` faz.** Ele aplica as migrações, confere as chaves, define a senha do `criarce_app` e copia os planos das tabelas antigas para o formato cifrado. Pode ser repetido sem duplicar. Um plano que não converte aparece na saída com o id e o motivo, continua na tabela antiga e é tentado de novo na próxima execução, sem impedir o app de iniciar. Falha nas migrações, nas chaves ou no login encerra com erro.

**Importando planos em arquivo.** Com a `DATABASE_URL` do superusuário definida e depois do `db:migrar`, rode `npm run db:importar`. O comando lê os arquivos JSON de `PLANS_DIR` (padrão `data/plans`), pode ser repetido sem duplicar e não sobrescreve um plano que já esteja mais novo no banco. Sem e-mail, os planos ficam sem dono; com `npm run db:importar -- pessoa@exemplo.com`, vão para a pessoa, que precisa ter uma conta de startup e ter entrado ao menos uma vez. Se ela participa de uma equipe, vão para a equipe. Ele também grava na tabela `startups_portfolio` as startups exibidas na tela de entrada. Na stack Docker:

```bash
docker compose run --rm -v "$PWD/data/plans:/app/data/plans:ro" migrar python -m criarce.operacao importar pessoa@exemplo.com
```

**Gravação idempotente.** Criar um plano e salvar uma parte exigem o cabeçalho `Idempotency-Key`, que o navegador envia sozinho. A mesma ação reenviada com a mesma chave devolve o resultado da primeira, sem duplicar; a mesma chave com outro conteúdo recebe 409. Dois planos podem ter o mesmo nome.

**Tabelas em uso**
- `entities.entity_registry` guarda cada plano, com nome, empresa e conteúdo cifrados, e `entities.entity_versions`, todas as suas versões. Um plano com `status` igual a `archived` está guardado, e não aparece no app: foi para uma equipe, ou era de uma equipe desfeita.
- `entities.jornadas` guarda, cifrados, o perfil e a trilha de cada pessoa e a cidade e a trilha de cada equipe, em uma linha por conta.
- `equipes`, `equipe_pessoas` e `equipe_passagens` guardam cada equipe, quem participa ou participou dela e qual plano da equipe veio de qual plano da pessoa. Os nomes ficam cifrados.
- `convites` guarda os convites de mentores e de colegas: o e-mail, a situação, as datas e o hash do token, nunca o link. Noventa dias depois de um convite vencer ou ser cancelado, o próximo convite criado retira o e-mail da linha.
- `vinculos` guarda qual mentor acompanha ou acompanhou cada equipe, só com identificadores e datas.
- `entities.documento_envios` guarda cada envio, com a versão exata que o mentor lê, e `entities.pareceres`, cada parecer, com a orientação e a autoria cifradas. Nenhum dos dois muda depois de gravado. **A versão citada por um envio não pode ser apagada**: o banco recusa. Uma rotina que retire versões antigas ([#47](https://github.com/ayslans/criarce-plano-de-negocios/issues/47)) precisa preservá-las.
- `entities.lista_versoes` guarda cada versão da lista de compras de cada equipe, com os itens, os dois JSON da pesquisa de preços e a autoria cifrados. Nenhuma muda depois de gravada, e a startup lê só as enviadas.
- `fase_conclusoes` guarda as fases que o CriarCE registrou para cada equipe, também as desfeitas.
- `ledger.outbox_events` guarda os avisos de parecer e de lista enviada, só com o identificador do parecer ou o número da versão.
- `idempotency.keys`, `ledger.transactions` e `audit.agent_action_log` guardam as chaves de reenvio, as alterações e a auditoria, sem o conteúdo dos planos.
- `security.accounts` guarda uma conta por pessoa e uma por equipe, cada uma com a sua chave cifrada. O PostgreSQL só mostra ao app as linhas da conta que fez a requisição.
- `startups_portfolio` guarda os metadados das fotos da tela de entrada (nome, segmento, descrição, arquivo e ordem). Os arquivos ficam em `public/portfolio`; sem a API, ou com a tabela vazia, a tela usa a lista padrão do código.
- `codigos_login` guarda o código de entrada por e-mail em andamento (só o HMAC), até ser usado ou, depois de vencido, até um novo pedido de código.
- `senhas_login` guarda o hash da senha de quem criou uma e as tentativas recentes.
- `users`, `oauth_accounts` e `sessoes` guardam as pessoas, com o tipo da conta, o vínculo com o Google (sem tokens do Google) e as sessões (só o hash do token). A linha da sessão permanece depois de sair ou expirar, sem dar acesso.

**Tabelas antigas.** `planos`, `plano_secoes`, `plano_avaliacoes` e `plano_alteracoes` não são mais usadas pelo app, mas **continuam com os dados em texto claro** até serem apagadas. Elas permitem voltar à versão anterior do app e guardam o histórico de alterações dela. Quando não precisar mais disso, confira que o último `db:migrar` terminou com `0 com falha`, vincule os planos sem dono e faça um backup. Depois apague as linhas, e não as tabelas, que o `db:migrar` ainda consulta:

```sql
truncate planos cascade;
```

**Testes.** `npm run test` cobre a interface e o motor de cálculo, sem banco. A suíte Python precisa de um PostgreSQL 17 real, em `TEST_DATABASE_URL`; no CI, ela roda no job `backend`.

Atenção: com `TEST_DATABASE_URL`, os testes esvaziam todas as tabelas a cada execução. Por segurança, o nome do banco precisa terminar em `_test` e a URL deve ser diferente de `DATABASE_URL`; caso contrário os testes se recusam a rodar. Para testar localmente, crie um banco separado no Postgres do `docker-compose.yml`:

```powershell
docker compose exec postgres psql -U criarce -c "create database criarce_test"
$env:TEST_DATABASE_URL = "postgres://criarce:criarce@localhost:5432/criarce_test"
cd backend
uv run pytest
```

Não rode duas execuções no mesmo banco ao mesmo tempo: cada teste limpa as tabelas. Se o Windows recusar um arquivo do ambiente Python porque o caminho da pasta é longo, defina antes um caminho curto: `$env:UV_PROJECT_ENVIRONMENT = "$env:TEMP\criarce-venv"`. Vale também para o `npm run dev:api`, o `npm run testar:precos` e os comandos `npm run db:*`.

## Equipes

Ao criar uma equipe, os planos da pessoa são copiados para a conta da equipe, e os originais ficam guardados na conta dela. A cópia é conferida antes de o original sair da lista, e qualquer diferença cancela a operação inteira. Nenhum plano é apagado.

| Situação | O que acontece com os planos |
| --- | --- |
| Uma pessoa sai da equipe | Ela volta a ver os seus planos como estavam no dia em que entrou. As cópias ficam na equipe |
| Uma pessoa volta à mesma equipe | O plano que ela guardou entra de novo, ao lado da cópia que tinha ficado. A equipe vê os dois, com o mesmo nome |
| A equipe é desfeita por este comando | Cada pessoa que ainda participa recebe os planos que trouxe, com o texto atual. Os criados na equipe, e os trazidos por quem já saiu, ficam com a representante. Entre estes, os que vieram de outra pessoa mudam de endereço |

**Roteiro de atualização**

1. Faça o [backup](#containers) do banco e das chaves. Guarde os dois juntos.
2. Atualize o app: `docker compose up -d --build --wait` e depois `docker compose restart nginx` na stack Docker, ou `npm run db:migrar` antes de iniciar a API local.
3. Confira que a conversão terminou com `0 com falha`. Na stack Docker, o resultado está em `docker compose logs migrar`; localmente, na saída do comando. Se houver falha, veja abaixo.
4. A passagem não tem comando: ela acontece quando a pessoa cria a equipe no app. Um plano das tabelas antigas que não converteu antes disso vai para a equipe no próximo `db:migrar`.

**Planos com falha.** O plano continua na origem e é tentado de novo a cada execução. Não esvazie as [tabelas antigas](#banco-de-dados) enquanto houver falha. Duas causas pedem uma decisão:

- **A conta do dono é de mentor ou do CriarCE.** Só contas de startup guardam planos. Se a pessoa deveria ser startup e virou administradora por engano, use `db:administrador` com `--retirar` e repita o `db:migrar`. Se ela usa outro e-mail para a startup, deixe o plano sem dono com `update planos set usuario_id = null where id = 'ID_DO_PLANO'`, rode o `db:migrar` e passe o plano ao outro e-mail com `db:vincular`.
- **A equipe já tem um plano com o mesmo id, que não veio dessa pessoa.** O plano do colega não é alterado. Para converter o dela, desfaça a equipe com o comando abaixo e rode o `db:migrar`, ou repita o comando que falhou (`db:importar` ou `db:vincular`): o plano vai para a conta da pessoa. Se a equipe for criada de novo, os dois entram nela, e o segundo recebe outro id.

**Volta.** O comando aceita o e-mail de qualquer participante e desfaz a equipe inteira:

```powershell
npm run db:desfazer-equipe -- pessoa@exemplo.com
```

Na stack Docker: `docker compose run --rm migrar python -m criarce.operacao desfazer-equipe pessoa@exemplo.com`.

A resposta diz quantos planos ficaram com a representante por não terem dono presente. A startup, a cidade e a trilha atuais também voltam para a jornada dela, os convites pendentes da equipe são cancelados, e o vínculo com o mentor termina. Se o comando falhar no meio, nada muda, e ele pode ser repetido. Depois, a pessoa pode criar outra equipe.

Um plano das tabelas antigas convertido quando o dono já estava na equipe conta como criado nela: ao desfazer, a versão atual fica com a representante. No `db:migrar` seguinte, que a stack Docker roda a cada subida, o dono volta a ver a versão antiga, a das tabelas antigas. Se ele precisar do texto atual, a representante o tem.

**Antes de voltar a uma versão do app sem equipes, desfaça todas.** Essa versão só lê a conta de cada pessoa, onde os planos levados estão guardados e não aparecem.

Ela também não conhece o tipo da conta: mentores, equipe do CriarCE e contas com acesso encerrado entram em uma área de startup vazia e podem criar planos, que ficam fora do alcance deles depois de atualizar de novo. Avise essas pessoas para não criarem planos enquanto a versão anterior estiver no ar.

1. Pare a API, para ninguém criar uma equipe nem gravar durante a volta: `docker compose stop api` na stack Docker, ou encerre o `npm run dev:api`.
2. Liste um e-mail de cada equipe ativa:

   ```bash
   docker compose exec -T postgres psql -U criarce -c "select min(u.email) from equipe_pessoas p join users u on u.id = p.usuario_id where p.saida_em is null group by p.equipe_id"
   ```

3. Rode o `desfazer-equipe` para cada e-mail da lista.
4. Repita a consulta. Se ainda houver linhas, volte ao passo 3.
5. Só com a consulta vazia, troque a versão do app e inicie a API. Na stack Docker, use os dois comandos do passo 2 do roteiro de atualização.

Prefira o comando a restaurar o backup: a restauração perde tudo o que foi escrito depois dele, em todas as contas.

## Containers

```
                  navegador
                      |
          Nginx (127.0.0.1:8080)            pgAdmin (127.0.0.1:5050)
     least_conn, limite de login por IP        |
          |                      |             |
    /api e /auth          demais endereços     |
          |                      |             |
   api #1  #2  #3           app #1  #2         |
      (FastAPI)              (Next.js)         |
          |                                    |
   PostgreSQL + pgvector (127.0.0.1:5432) -----+
```

O Nginx envia `/api` e `/auth` para a API e o resto para o Next.js, reparte as requisições pela réplica com menos conexões e limita o corpo a 2 MB. As réplicas não publicam porta: todo o tráfego passa por ele.

O `migrar` roda uma vez a cada `up`, com a mesma imagem da API: aplica as migrações, prepara as chaves e converte os planos antigos. A `api` só inicia depois do banco saudável e da migração concluída. As chaves ficam no volume `criarce-chaves`, que o `migrar` grava e a `api` só lê. A API entra no banco como `criarce_app`, sem superusuário. O `app` (Next.js) não recebe segredos, banco nem chaves, e alcança a API por `API_URL`.

**Subindo no WSL** (Docker instalado na distribuição, sem Docker Desktop):

```bash
cp -n .env.example .env   # -n mantém um .env existente; preencha antes de subir (veja abaixo)
docker compose up -d --build --wait
bash scripts/smoke-stack.sh
```

No `.env`, descomente e preencha `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `SESSION_SECRET` ([como obter](#login-com-google)); sem elas a API não inicia. Deixe `DATABASE_URL`, `GOOGLE_REDIRECT_URI` e `APP_FRONTEND_URL` comentadas: o `docker-compose.yml` já as define para `http://localhost:8080`. Só o banco (`docker compose up -d postgres`) dispensa o `.env`.

Ao atualizar uma stack que já estava no ar, rode também `docker compose restart nginx`: o Compose não recria o Nginx quando só o `docker/nginx.conf` muda, e ele seguiria com a configuração antiga. Para sair de uma versão em que o Next.js ainda era a API, ou voltar a ela, siga o [roteiro de troca do backend](troca-backend.md), com backup e verificação.

**Atualização com a migração `0009`.** Ela apaga do banco os tokens do Google, e isso não tem volta. Faça o [backup](#containers) do banco e das chaves antes de atualizar. O login com Google pode falhar por alguns segundos, entre a migração e a troca das réplicas da API. A API não usa mais a `TOKEN_ENCRYPTION_KEY`, mas mantenha a linha no `.env` enquanto a volta à versão anterior interessar: sem ela, a versão anterior não inicia. Para o login com Google funcionar nela depois da migração, siga a [volta](troca-backend.md#volta).

**Atualização com a Jornada Hard.** Atualize `api` e `app` juntos e, se precisar voltar, volte os dois juntos: depois do login, a API leva a `/jornada`, que responde 404 em um `app` anterior. O `docker compose up -d --build --wait` atualiza os dois. Faça antes o [backup](#containers) do banco e das chaves.

O endereço de retorno do login (`/auth/google/callback`) não gera log no Nginx, nem em falha de proxy: para investigar um erro nele, use `docker compose logs api`.

- App: http://localhost:8080
- pgAdmin: http://localhost:5050 abre direto, sem tela de login (modo desktop, só em 127.0.0.1). O servidor "CriarCE" já vem cadastrado, mas a primeira conexão pede a senha do banco (`POSTGRES_PASSWORD`, padrão `criarce`). O `docker/pgadmin/servers.json` assume usuário e banco `criarce`; ajuste-o se mudar `POSTGRES_USER` ou `POSTGRES_DB`.
- Escalar: `docker compose up -d --scale api=5`
- Parar: `docker compose down` (mantém os dados; `-v` apaga os volumes, com o banco **e as chaves**)

Trocar `POSTGRES_PASSWORD` com o volume já criado não altera a senha do banco: rode `docker compose down -v` (apaga os dados e as chaves) ou `ALTER USER` no Postgres.

**Backup.** O banco e as chaves formam um par: o backup do banco guarda os planos, o perfil e a trilha de cada conta, e só a chave `mestra` abre esse conteúdo. Os comandos gravam os dois em uma pasta com data e hora, fora do projeto, e avisam se a chave não entrou; eles não conferem se ela é a do banco. Guarde essa pasta em local protegido, porque ela dá acesso aos planos, aos perfis e às trilhas de todas as contas. Troque `criarce` se mudou `POSTGRES_USER` ou `POSTGRES_DB`. No Windows, rode os blocos desta seção no WSL.

Com a stack completa, as chaves estão no volume:

```bash
(
set -eu
umask 077
pasta=~/criarce-backup/$(date +%Y%m%d-%H%M%S)
mkdir -p "$pasta"
docker compose exec -T postgres pg_dump -U criarce -Fc criarce > "$pasta/banco.dump"
docker compose run --rm --no-deps -T migrar tar -C /app/data -cf - chaves > "$pasta/chaves.tar"
tar -tf "$pasta/chaves.tar" | grep -qx chaves/mestra || { echo "BACKUP INCOMPLETO: falta chaves/mestra em $pasta" >&2; exit 1; }
echo "Backup completo em $pasta"
)
```

Com `npm run dev:api` e só o PostgreSQL no Docker, as chaves estão em `data/chaves`. Se você definiu `CHAVES_DIR`, por exemplo `/srv/criarce/chaves`, troque `data` por `/srv/criarce` em `tar -C data`. A pasta precisa se chamar `chaves`, porque a restauração procura esse nome no arquivo:

```bash
(
set -eu
umask 077
pasta=~/criarce-backup/$(date +%Y%m%d-%H%M%S)
mkdir -p "$pasta"
docker compose exec -T postgres pg_dump -U criarce -Fc criarce > "$pasta/banco.dump"
tar -C data -cf "$pasta/chaves.tar" chaves
tar -tf "$pasta/chaves.tar" | grep -qx chaves/mestra || { echo "BACKUP INCOMPLETO: falta chaves/mestra em $pasta" >&2; exit 1; }
echo "Backup completo em $pasta"
)
```

**Restauração.** Apaga o banco atual e troca as chaves pelas do backup. Se o banco ainda abre, faça antes um backup dele; se não abre, siga em frente: as chaves atuais são guardadas em `~/criarce-backup` antes da troca. Informe em `pasta` o backup desejado. Os arquivos são conferidos antes de qualquer mudança. Um erro interrompe a sequência, e o bloco pode ser repetido do início. Se repetir, o arquivo `chaves-anteriores-*.tar` mais antigo é o que tem as chaves originais: não o apague.

```bash
(
set -eu
umask 077
pasta=~/criarce-backup/AAAAMMDD-HHMMSS
docker compose up -d --wait postgres
docker compose exec -T postgres pg_restore -f /dev/null < "$pasta/banco.dump"
lista=$(docker compose exec -T postgres pg_restore --list < "$pasta/banco.dump")
if printf '%s\n' "$lista" | grep chave_mestra > /dev/null; then
  tar -tf "$pasta/chaves.tar" | grep -qx chaves/mestra || { echo "Falta chaves/mestra em $pasta; nada foi alterado." >&2; exit 1; }
fi
docker compose stop api
if [ -f "$pasta/chaves.tar" ]; then
  mkdir -p ~/criarce-backup
  anteriores=~/criarce-backup/chaves-anteriores-$(date +%Y%m%d-%H%M%S).tar
  docker compose run --rm --no-deps -T migrar tar -C /app/data -cf - chaves > "$anteriores"
  if tar -tf "$anteriores" | grep -qx chaves/mestra; then echo "Chaves anteriores guardadas em $anteriores"; else rm "$anteriores"; fi
  docker compose run --rm --no-deps -T migrar tar -C /app/data -xf - < "$pasta/chaves.tar"
fi
docker compose exec -T postgres dropdb -U criarce --if-exists --force criarce
docker compose exec -T postgres createdb -U criarce criarce
docker compose run --rm -T migrar env CHAVES_DIR=/tmp/chaves python -m criarce.operacao migrar
docker compose exec -T postgres dropdb -U criarce --if-exists --force criarce
docker compose exec -T postgres createdb -U criarce criarce
docker compose exec -T postgres pg_restore -U criarce -d criarce --single-transaction < "$pasta/banco.dump"
docker compose up -d --wait
)
```

O `migrar`, no meio do bloco, cria os papéis de acesso, que o `pg_dump` não inclui, com uma chave temporária que some com o container. Por isso o banco é recriado duas vezes: antes, para não depender do estado atual, e depois, para receber o backup vazio. O último comando aplica as migrações que faltarem ao backup e define a senha do `criarce_app`. Logo depois dele, o Nginx pode responder 502 por até 10 segundos, enquanto encontra as novas réplicas.

Com `npm run dev:api`, encerre-o antes e mude dois pontos do bloco. Troque o trecho de `if [ -f "$pasta/chaves.tar" ]` até o `fi` sozinho na linha, logo antes do primeiro `dropdb`, pelas linhas abaixo, com o mesmo cuidado sobre `CHAVES_DIR`; a pasta anterior fica ao lado da nova, com a data no nome. Apague o último `docker compose up -d --wait` e, em um terminal com a `DATABASE_URL` do superusuário definida, execute `npm run db:migrar` antes de iniciar a API de novo.

```bash
if [ -f "$pasta/chaves.tar" ]; then
  mkdir -p data
  [ ! -d data/chaves ] || mv data/chaves "data/chaves-anteriores-$(date +%Y%m%d-%H%M%S)"
  tar -C data -xf "$pasta/chaves.tar"
fi
```

**Atualizando da versão com planos em texto claro.** O app para antes do backup, para nenhuma gravação ficar só nas tabelas antigas. Essa versão ainda não tem chaves, então o backup leva só o banco:

```bash
(
set -eu
umask 077
pasta=~/criarce-backup/$(date +%Y%m%d-%H%M%S)-antes
mkdir -p "$pasta"
docker compose stop app
docker compose exec -T postgres pg_dump -U criarce -Fc criarce > "$pasta/banco.dump"
situacao=0
docker compose up -d --build --wait || situacao=$?
docker compose restart nginx
docker compose logs migrar
[ "$situacao" -eq 0 ] || { echo "A atualização falhou e o app pode estar fora do ar. Veja o log acima e docker compose ps." >&2; exit 1; }
)
```

O log do `migrar` mostra os planos convertidos e, se houver, os que falharam. Se algum passo falhar, o app pode ficar parado: corrija a causa e rode o bloco de novo, mas guarde o primeiro backup `-antes`, feito antes da conversão. Se tudo der certo, faça um backup completo, agora com as chaves. As [tabelas antigas](#banco-de-dados) continuam com texto claro até serem apagadas.

O backup `-antes` é restaurado com os mesmos comandos, que pulam a etapa das chaves. O `migrar` então aproveita a chave que já estiver no volume, ou cria uma, e converte os planos de novo. Para voltar à versão anterior do app, troque a última linha da restauração por `docker compose down`, volte o código para essa versão e rode `docker compose up -d --build --wait`; o que foi gravado depois da atualização não volta junto. **Esse backup guarda os planos em texto claro:** apague-o quando não precisar mais voltar.

A extensão `vector` é criada por um script de inicialização, que só roda em volume vazio. Em um volume já existente, crie a extensão manualmente com `create extension vector`.

Para desenvolver com `npm run dev` e `npm run dev:api`, suba só o banco com `docker compose up -d postgres`; o `docker compose up -d` sem argumentos constrói e sobe a stack inteira. As duas formas usam o mesmo banco e precisam da mesma chave. Os comandos abaixo copiam a chave e param com erro se o destino já tiver uma. Se a stack já rodou, copie as chaves dela antes do `npm run db:migrar` local:

```bash
(
set -eu
mkdir -p data
[ ! -e data/chaves/mestra ] || { echo "data/chaves/mestra já existe; nada foi copiado." >&2; exit 1; }
docker compose run --rm --no-deps -T migrar tar -C /app/data -cf - chaves | tar -C data -xkf -
[ -f data/chaves/mestra ] || { echo "A stack ainda não tem a chave mestra." >&2; exit 1; }
)
```

Se o `db:migrar` local rodou primeiro, leve as chaves para a stack antes de subi-la:

```bash
(
set -eu
[ -f data/chaves/mestra ] || { echo "Falta data/chaves/mestra." >&2; exit 1; }
docker compose build migrar
tar -C data -cf - chaves | docker compose run --rm --no-deps -T migrar tar -C /app/data -xkf -
)
```

## Sugestões de IA

São opcionais. Para ativá-las na stack Docker:

1. Preencha `OPENAI_API_KEY` no `.env`. Só com ela, as sugestões já funcionam, sem consultar materiais. `IA_MODELO` troca o modelo padrão, `gpt-4o-mini`.
2. Para que elas usem os materiais do CriarCE, prepare a base e carregue os documentos, como descrito a seguir, e preencha `IA_DATABASE_URL` com a senha de leitura.
3. Recrie a API, que só lê essas variáveis ao iniciar:

```bash
docker compose up -d --wait api && docker compose restart nginx
```

Para desligar, esvazie `OPENAI_API_KEY` e repita o passo 3: o botão some, e os documentos ficam como estão. O que é enviado à OpenAI, o custo e os limites estão no [README](../README.md#preenchimento-assistido-por-ia).

**Pesquisa de preços.** Consulta o Google Shopping pelo [Serper](https://serper.dev), com a IA preparando a busca e escolhendo os resultados. Usa a `OPENAI_API_KEY` e a `SERPER_API_KEY`: sem uma delas, a pesquisa não é oferecida. O Serper recebe só a frase de busca, o país e o idioma e, de cada oferta escolhida, o nome do produto e da loja, para achar a página dele na loja. Ele anuncia 2.500 consultas gratuitas e, depois, um pacote inicial de US$ 50 com 50 mil créditos, válidos por seis meses.

Para conferir as chaves e o formato das respostas, crie a chave no painel do Serper, grave-a no `.env` e rode, na raiz do projeto:

```bash
npm run testar:precos
```

O comando pesquisa dez componentes comuns, com até 70 créditos do Serper e 30 pedidos curtos à OpenAI. Ele mostra a loja, o preço e o site de cada oferta e guarda as respostas em `data/teste-precos/`, fora do Git. As chaves não aparecem. Nos containers, o comando é `docker compose run --rm api python -m criarce.operacao testar-precos`, e as respostas não ficam guardadas. Para desligar a pesquisa, esvazie `SERPER_API_KEY` e recrie a API.

No teste de 26 de dezembro de 2026, com dez itens e 14 consultas:

| Ponto | Resultado |
|---|---|
| Campos usados | `title`, `source`, `price` e `link`. O preço em promoção vem com "agora" no fim, como em "R$ 74,26 agora" |
| Custo | 2 créditos por consulta, com 40 resultados. Pedir menos resultados não muda a quantidade nem o custo. A busca da página da loja custa 1 crédito por oferta. Com ela, os dez itens usaram 52 créditos |
| Página da loja | Em 30 ofertas, 20 levam à página do produto na loja, e 10 ficam com a do Google. O site da loja em outro país e a embalagem com outra quantidade são recusados |
| Links | 208 dos 560 resultados trazem link, e os outros são descartados. O link abre a página do produto no Google, que tem o botão "Visitar o site" da loja. Por isso o app busca a página da loja e só usa a do Google quando não a encontra |
| Preços | Em 3 de 4 páginas abertas, a loja e o preço eram os da resposta. Na outra, a página mostrou outro anúncio. O frete não entra no preço |

**Base de conhecimento da IA.** É opcional e fica no mesmo PostgreSQL, no banco `criarce_ia`, com papéis que não leem planos nem usuários. Preencha `IA_DB_SENHA_LEITURA` e `IA_DB_SENHA_INGESTAO` no `.env` e rode, com a stack no ar:

```bash
docker compose run --rm ia-preparar
```

O comando pode ser repetido: ele mantém os documentos e reaplica as senhas do `.env`. Não ative o perfil `ia` junto do `up --wait`: o serviço termina ao concluir, e o Compose trata isso como falha. O backup dos planos não inclui essa base, que pode ser refeita a partir dos documentos.

**Carga de documentos da IA.** O MinIO guarda os arquivos, e o Airflow os leva à base. Os dois só precisam estar ligados durante a carga: juntos usam cerca de 1,3 GB de memória, e a imagem do Airflow ocupa 3,7 GB em disco. O texto dos documentos é enviado à OpenAI, com custo por uso, para gerar os vetores da busca: carregue só material que possa ser compartilhado com ela.

1. Preencha no `.env` as variáveis `IA_*` do `.env.example`, com as senhas geradas pelo comando indicado nele, e a `OPENAI_API_KEY`.
2. Ligue os serviços. A primeira vez demora alguns minutos, porque compila o MinIO:

```bash
docker compose up -d --build --wait ia-airflow-api
```

3. No MinIO, em http://localhost:9001, envie arquivos PDF, TXT ou MD para a pasta `criarce/` do bucket `raw-documents`. Arquivos fora dessa pasta são ignorados.
4. No Airflow, em http://localhost:8082, inicie a DAG `rag_document_ingestion` e acompanhe o resultado.
5. Desligue os serviços. Os arquivos, a base e o histórico permanecem:

```bash
docker compose stop ia-airflow-api ia-airflow-scheduler ia-airflow-dag-processor ia-minio
```

Cada carga deixa a base igual à pasta: arquivo sem mudança é ignorado, alterado é refeito e removido sai da base. A exceção é a pasta vazia, que não apaga nada. PDF digitalizado, sem texto, não entra na base e aparece no resumo como `empty`.
