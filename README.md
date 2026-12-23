<div align="center">

<img src="public/logo-criarce.webp" alt="CriarCE" width="96" />

# CriarCE · Plano de Negócios

**Plano de negócios guiado para as startups de hardware incubadas no CriarCE**, programa da Secitece (Secretaria da Ciência, Tecnologia e Educação Superior do Ceará).

![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)
![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-Base_UI-000000?logo=shadcnui&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-5-433E38)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)
![React Hook Form](https://img.shields.io/badge/React_Hook_Form-7-EC5990?logo=reacthookform&logoColor=white)
![Recharts](https://img.shields.io/badge/Recharts-3-22B5BF)
![Vitest](https://img.shields.io/badge/Vitest-992_testes-6E9F18?logo=vitest&logoColor=white)
![Node](https://img.shields.io/badge/Node-26-5FA04E?logo=nodedotjs&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-Python_3.12-009688?logo=fastapi&logoColor=white)

</div>

---

## Sumário

- [Visão geral](#visão-geral)
- [Funcionalidades](#funcionalidades)
- [Começando](#começando)
- [Login com Google](#login-com-google)
- [Login com e-mail](#login-com-e-mail)
- [Banco de dados](#banco-de-dados)
- [Containers](#containers)
- [Comandos](#comandos)
- [Arquitetura](#arquitetura)
- [API](#api)
- [Motor de cálculo](#motor-de-cálculo)
- [Design system](#design-system)
- [Boas práticas](#boas-práticas)
- [Fluxo de contribuição](#fluxo-de-contribuição)
- [Contribuidores](#contribuidores)
- [Documentação](#documentação)
- [Limitações conhecidas](#limitações-conhecidas)

---

## Visão geral

O aplicativo transforma a planilha SEBRAE de plano de negócios (48 abas) em uma experiência web guiada, em seis etapas: **Identificação, Mercado, Marketing, Operacional, Financeiro e Parecer**. Cada tela salva sozinha, os cálculos são refeitos a cada edição e o plano termina em um relatório pronto para imprimir ou salvar em PDF.

O motor financeiro reproduz a planilha **ao centavo**, validado contra valores recalculados pelo próprio Excel.

## Funcionalidades

| Área | O que oferece |
| --- | --- |
| Entrada | Login com Google, com e-mail e senha ou com código por e-mail, em tela no estilo do portfólio [criarce.info](https://criarce.info), com as startups reais do programa |
| Bloco estratégico | Sumário, mercado, clientes, fornecedores, concorrentes, matriz FOFA, marketing e operação |
| Bloco financeiro | Investimentos, faturamento, mão de obra, custos, tributos (MEI, Simples, Presumido e Real), financiamento e projeção de 5 anos |
| Indicadores | DRE expansível, ponto de equilíbrio, payback, TIR, VPL, cenários e parâmetros editáveis |
| Avaliação | Nota do consultor por tela (Regular, Bom ou Ótimo) e parecer final |
| Relatório | Versão para impressão com checklist do que falta preencher |
| Experiência | Salvamento automático, tema claro e escuro, layout para celular, tablet e computador, orientação (i) em cada seção |

## Começando

**Requisitos:** Node 26, npm 12, [uv](https://docs.astral.sh/uv/) (instala o Python 3.12 sozinho) e um PostgreSQL 17 com pgvector, que o `docker-compose.yml` oferece.

O app tem dois processos: a interface (Next.js) e a API (FastAPI, em `backend/`). **O `npm run dev` sozinho não basta:** sem a API, a tela de entrada abre, mas o login e os planos não respondem.

Prepare uma vez:

```powershell
npm install
docker compose up -d postgres
$env:DATABASE_URL = "postgres://criarce:criarce@localhost:5432/criarce"
npm run db:migrar
Add-Content .env.local "`nAUTH_DESATIVADA=1`nDATABASE_URL=postgres://criarce_app@localhost:5432/criarce"
```

Se o Windows recusar o ambiente Python por causa do caminho longo da pasta, veja [como usar um caminho curto](#banco-de-dados), no fim da seção. Com o Docker só no WSL, rode a linha do `docker` nele. Se a stack de containers já rodou nesta máquina, [copie antes as chaves dela](#containers): o banco é o mesmo.

Depois, em dois terminais novos, para que a `DATABASE_URL` do superusuário não valha neles:

```powershell
npm run dev:api
```

```powershell
npm run dev
```

O app abre em `http://localhost:3000`, na tela de entrada, e o Next.js encaminha `/api` e `/auth` para a API, em `http://127.0.0.1:8000`. Com `AUTH_DESATIVADA=1`, o botão "Entrar com Google" leva direto à lista de planos, sem conta. Sem essa linha, a API só inicia com as variáveis do [login](#login-com-google) definidas. Ela vale só para desenvolvimento: em produção (`npm run start` e containers) a API e o Next.js se recusam a iniciar com ela.

**Plano de exemplo.** Com os dois processos rodando, crie um plano fictício completo. Com o login ativo, defina antes `CRIARCE_SESSAO` com o valor do cookie `criarce_sessao` do navegador, e o plano fica na sua conta:

```powershell
node scripts/criar-plano-exemplo.mjs
```

**Onde ficam os dados.** No PostgreSQL, com os planos cifrados. Os arquivos JSON de `data/plans`, usados por versões anteriores sem banco, entram nele com o comando de [importação](#banco-de-dados).

**Demonstração online.** Uma versão estática roda no GitHub Pages: <https://ayslans.github.io/criarce-plano-de-negocios/>. Ela mantém a entrada própria, sem login com Google: qualquer e-mail válido e senha preenchida levam à lista. Sem servidor, os planos ficam salvos no navegador de quem usa (até 12 por navegador). A publicação acontece a cada push na `main` pelo workflow `.github/workflows/pages.yml`; para gerar localmente, rode `npx next build` com `GITHUB_PAGES=1` e veja a pasta `out/`.

## Login com Google

Cada pessoa entra com a conta Google e vê só os planos que criou. A sessão dura 7 dias. **Consultores também só veem os próprios planos** até existirem papéis no sistema.

A API confere as variáveis ao iniciar e, se faltar alguma, encerra citando o nome dela. O Next.js só usa `APP_FRONTEND_URL` e o endereço da API (`API_URL`), e não recebe segredos:

| Variável | Valor |
| --- | --- |
| `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` | Credencial criada no Google Cloud (passos abaixo) |
| `GOOGLE_REDIRECT_URI` | `<origem do app>/auth/google/callback`, igual à cadastrada no Google |
| `APP_FRONTEND_URL` | `<origem do app>/planos`, para onde a pessoa vai depois de entrar |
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

`entity_id` identifica o plano no banco. O id que aparece no endereço fica só no conteúdo cifrado, então não serve de filtro em SQL. Importação, conversão, vínculo e gravações com o login desativado são registrados sem sessão e não entram nesta consulta. O conteúdo de cada versão fica cifrado em `entities.entity_versions`; ainda não há tela para voltar a uma versão anterior.

## Login com e-mail

Opção ao lado do Google: a pessoa entra com e-mail e senha ou com um código de 6 números enviado pelo [Resend](https://resend.com). No primeiro acesso por código a conta é criada. Para criar, trocar ou recuperar a senha, ela escolhe **Criar ou trocar senha**, confirma o e-mail com o código e define a senha. Quem usa o mesmo e-mail no Google, na senha e no código entra na mesma conta e vê os mesmos planos.

| Variável | Valor |
| --- | --- |
| `RESEND_API_KEY` | Chave criada em **API Keys** no Resend. Sem ela, a tela oferece só o Google |
| `RESEND_FROM` | Remetente, como `CriarCE <acesso@seudominio.com>`. Padrão: `CriarCE <onboarding@resend.dev>` |

O remetente padrão serve só para teste: o Resend entrega apenas ao e-mail da própria conta. Para enviar a outras pessoas, verifique um domínio em **Domains** e defina `RESEND_FROM` com um endereço dele. As variáveis do [login com Google](#login-com-google) continuam obrigatórias.

O código vale por 10 minutos, funciona uma vez e aceita até 5 tentativas. Cada e-mail recebe no máximo um código por minuto e 5 por hora. O banco guarda só o HMAC do código. Na stack Docker, o Nginx também limita os pedidos de login por endereço IP: 30 por minuto, com rajada de 20. Atrás de outro proxy, todos chegariam com o mesmo endereço; nesse caso, aplique o limite no proxy externo.

A senha tem de 8 a 128 caracteres, e o banco guarda só o hash (scrypt, com sal por pessoa). Depois de 10 tentativas sem acerto, a entrada com senha daquela conta para por 15 minutos; o código e o Google continuam funcionando. Trocar a senha encerra as sessões abertas da pessoa.

## Banco de dados

A API grava os planos em PostgreSQL e não inicia sem `DATABASE_URL`, mesmo com `AUTH_DESATIVADA=1`. Os passos para subir o banco local estão em [Começando](#começando).

**Qual `DATABASE_URL` cada comando usa**

| Comando | Login na URL | Onde a variável fica |
| --- | --- | --- |
| `npm run dev:api` | `criarce_app`, sem senha: `postgres://criarce_app@localhost:5432/criarce` | `.env.local` |
| `npm run db:migrar`, `db:importar` e `db:vincular` | Superusuário: `postgres://criarce:criarce@localhost:5432/criarce` | Terminal, porque eles não leem o `.env.local` |
| Containers `api` e `migrar` | `criarce_app` na `api` e superusuário no `migrar` | Definidas pelo `docker-compose.yml` |
| `npm run dev` | Não usa | |

A API lê a senha do `criarce_app` na pasta de chaves. Só os comandos de operação usam o superusuário, porque criam papéis de acesso e atravessam contas.

Em um banco novo, e sempre que atualizar o app, rode `npm run db:migrar` antes de iniciar a API; sem as tabelas e a chave da versão ela responde com erro. Na stack Docker isso é automático. O container `migrar` usa a imagem da API e roda os mesmos comandos:

| Local | Na stack Docker |
| --- | --- |
| `npm run db:migrar` | `docker compose run --rm migrar python -m criarce.operacao migrar` |
| `npm run db:importar -- [e-mail]` | `docker compose run --rm -v "$PWD/data/plans:/app/data/plans:ro" migrar python -m criarce.operacao importar [e-mail]` |
| `npm run db:vincular -- <e-mail> <id>` | `docker compose run --rm migrar python -m criarce.operacao vincular <e-mail> <id>` |

Se o banco estiver fora do ar, a API responde 503 com uma mensagem clara.

**Chaves.** Os planos ficam cifrados no banco. `npm run db:migrar` cria a pasta `data/chaves` (fora do Git; mude com `CHAVES_DIR`) com dois arquivos:
- `mestra` abre todos os planos. **Sem ela, os planos do banco ficam ilegíveis, e não há como recuperá-la.** O `db:migrar` nunca a substitui: se o arquivo faltar ou for de outro banco, ele para e pede o backup. Em um banco que ainda não registrou nenhuma chave, usa o arquivo existente ou cria um.
- `senha-app` é a senha do `criarce_app`, o login sem superusuário com que a API entra no banco.

Use uma única pasta de chaves por servidor PostgreSQL. O `criarce_app` vale para o servidor inteiro, então dois bancos com pastas diferentes trocam a senha um do outro. Veja em [Containers](#containers) como fazer backup, esteja a pasta em `data/chaves` ou no volume da stack, e como usar o banco da stack no `npm run dev`.

**O que o `db:migrar` faz.** Ele aplica as migrações, confere as chaves, define a senha do `criarce_app` e copia os planos das tabelas antigas para o formato cifrado. Pode ser repetido sem duplicar. Um plano que não converte aparece na saída com o id e o motivo, continua na tabela antiga e é tentado de novo na próxima execução, sem impedir o app de iniciar. Falha nas migrações, nas chaves ou no login encerra com erro.

**Importando planos em arquivo.** Com a `DATABASE_URL` do superusuário definida e depois do `db:migrar`, rode `npm run db:importar`. O comando lê os arquivos JSON de `PLANS_DIR` (padrão `data/plans`), pode ser repetido sem duplicar e não sobrescreve um plano que já esteja mais novo no banco. Sem e-mail, os planos ficam sem dono; com `npm run db:importar -- pessoa@exemplo.com`, vão para a pessoa, que precisa ter entrado ao menos uma vez. Ele também grava na tabela `startups_portfolio` as startups exibidas na tela de entrada. Na stack Docker:

```bash
docker compose run --rm -v "$PWD/data/plans:/app/data/plans:ro" migrar python -m criarce.operacao importar pessoa@exemplo.com
```

**Gravação idempotente.** Criar um plano e salvar uma parte exigem o cabeçalho `Idempotency-Key`, que o navegador envia sozinho. A mesma ação reenviada com a mesma chave devolve o resultado da primeira, sem duplicar; a mesma chave com outro conteúdo recebe 409. Dois planos podem ter o mesmo nome.

**Tabelas em uso**
- `entities.entity_registry` guarda cada plano, com nome, empresa e conteúdo cifrados, e `entities.entity_versions`, todas as suas versões.
- `idempotency.keys`, `ledger.transactions` e `audit.agent_action_log` guardam as chaves de reenvio, as alterações e a auditoria, sem o conteúdo dos planos.
- `security.accounts` guarda uma conta por pessoa, com a chave dela cifrada. O PostgreSQL só mostra ao app as linhas da conta que fez a requisição.
- `startups_portfolio` guarda os metadados das fotos da tela de entrada (nome, segmento, descrição, arquivo e ordem). Os arquivos ficam em `public/portfolio`; sem a API, ou com a tabela vazia, a tela usa a lista padrão do código.
- `codigos_login` guarda o código de entrada por e-mail em andamento (só o HMAC), até ser usado ou, depois de vencido, até um novo pedido de código.
- `senhas_login` guarda o hash da senha de quem criou uma e as tentativas recentes.
- `users`, `oauth_accounts` e `sessoes` guardam as pessoas, o vínculo com o Google (sem tokens do Google) e as sessões (só o hash do token). A linha da sessão permanece depois de sair ou expirar, sem dar acesso.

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

Não rode duas execuções no mesmo banco ao mesmo tempo: cada teste limpa as tabelas. Se o Windows recusar um arquivo do ambiente Python porque o caminho da pasta é longo, defina antes um caminho curto: `$env:UV_PROJECT_ENVIRONMENT = "$env:TEMP\criarce-venv"`. Vale também para o `npm run dev:api` e os comandos `npm run db:*`.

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

Ao atualizar uma stack que já estava no ar, rode também `docker compose restart nginx`: o Compose não recria o Nginx quando só o `docker/nginx.conf` muda, e ele seguiria com a configuração antiga. Para sair de uma versão em que o Next.js ainda era a API, ou voltar a ela, siga o [roteiro de troca do backend](docs/troca-backend.md), com backup e verificação.

**Atualização com a migração `0009`.** Ela apaga do banco os tokens do Google, e isso não tem volta. Faça o [backup](#containers) do banco e das chaves antes de atualizar. O login com Google pode falhar por alguns segundos, entre a migração e a troca das réplicas da API. A API não usa mais a `TOKEN_ENCRYPTION_KEY`, mas mantenha a linha no `.env` enquanto a volta à versão anterior interessar: sem ela, a versão anterior não inicia. Para o login com Google funcionar nela depois da migração, siga a [volta](docs/troca-backend.md#volta).

O endereço de retorno do login (`/auth/google/callback`) não gera log no Nginx, nem em falha de proxy: para investigar um erro nele, use `docker compose logs api`.

- App: http://localhost:8080
- pgAdmin: http://localhost:5050 abre direto, sem tela de login (modo desktop, só em 127.0.0.1). O servidor "CriarCE" já vem cadastrado, mas a primeira conexão pede a senha do banco (`POSTGRES_PASSWORD`, padrão `criarce`). O `docker/pgadmin/servers.json` assume usuário e banco `criarce`; ajuste-o se mudar `POSTGRES_USER` ou `POSTGRES_DB`.
- Escalar: `docker compose up -d --scale api=5`
- Parar: `docker compose down` (mantém os dados; `-v` apaga os volumes, com o banco **e as chaves**)

Trocar `POSTGRES_PASSWORD` com o volume já criado não altera a senha do banco: rode `docker compose down -v` (apaga os dados e as chaves) ou `ALTER USER` no Postgres.

**Backup.** O banco e as chaves formam um par: um backup do banco sem a chave `mestra` não abre nenhum plano. Os comandos gravam os dois em uma pasta com data e hora, fora do projeto, e avisam se a chave não entrou; eles não conferem se ela é a do banco. Guarde essa pasta em local protegido, porque ela dá acesso a todos os planos. Troque `criarce` se mudou `POSTGRES_USER` ou `POSTGRES_DB`. No Windows, rode os blocos desta seção no WSL.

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

## Comandos

| Comando | Função |
| --- | --- |
| `npm run dev` | Interface em desenvolvimento (porta 3000). Precisa da API |
| `npm run dev:api` | API em desenvolvimento (porta 8000), com as variáveis do `.env.local` |
| `npm run build` | Build de produção |
| `npm run start` | Servir o build de produção da interface. Precisa de `API_URL` e `APP_FRONTEND_URL` definidas e de um proxy, como o Nginx da stack, que leve `/api` e `/auth` à API |
| `npm run test` | Testes unitários, de componentes e golden (Vitest) |
| `npm run lint` | Análise estática (ESLint) |
| `npm run typecheck` | Verificação de tipos (TypeScript) |
| `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src` | Testes, análise estática e tipos da API, na pasta `backend/` |
| `docker compose up -d postgres` | Sobe só o PostgreSQL local (porta 5432), para o `npm run dev:api` |
| `docker compose up -d --build --wait` | Sobe a stack completa: Nginx, 3 réplicas da API, 2 do Next.js, PostgreSQL com pgvector e pgAdmin |
| `bash scripts/smoke-stack.sh` | Teste de fumaça da stack em containers |
| `npm run db:migrar` | Aplica as migrações em `DATABASE_URL` (superusuário), prepara as chaves e converte os planos das tabelas antigas |
| `npm run db:vincular -- <e-mail> <id>` | Dá a uma pessoa um plano sem dono |
| `npm run db:importar -- [e-mail]` | Importa os planos de `PLANS_DIR`, para a pessoa ou sem dono, e o portfólio da tela de entrada para o banco |
| `node scripts/criar-plano-exemplo.mjs` | Cria um plano de exemplo pela API (com o login ativo, usa a sessão de `CRIARCE_SESSAO`) |
| `pwsh scripts/gerar-golden.ps1 -Cenario <nome>` | Recalcula um cenário no Excel e grava a fixture |
| `python scripts/dump-formulas.py <xlsx> <pasta>` | Exporta as fórmulas da planilha por aba |

**Migração nova.** Crie `backend/migracoes/NNNN_nome.sql`, com `--> statement-breakpoint` entre os comandos, e acrescente a entrada correspondente em `backend/migracoes/meta/_journal.json`, com `tag` igual ao nome do arquivo sem `.sql` e `when` maior que o da anterior. Nunca edite uma migração já aplicada; crie outra.

## Arquitetura

Dois processos sobre o mesmo PostgreSQL: a interface em Next.js (App Router), organizada por funcionalidade, e a API em FastAPI, dona do login, dos planos e do banco. O motor de cálculo é TypeScript puro, sem React, e é a única fonte dos números exibidos.

```mermaid
flowchart LR
  UI["Telas<br/>React Hook Form + Zod"] -->|atualizarSecao| Store["Zustand<br/>usePlanStore"]
  Store -->|calcularPlano| Engine["Motor<br/>src/engine"]
  Engine -->|ResultadoPlano| Store
  Store -->|autosave 800 ms| Query["TanStack Query"]
  Query -->|"PATCH /api/plans/:id/sections/:secao<br/>com Bearer"| Proxy["Nginx<br/>(npm run dev: Next.js)"]
  Proxy --> API["FastAPI<br/>backend/"]
  API --> Pg[("PostgreSQL<br/>planos cifrados")]
```

```
src/
├── app/                 rotas (App Router): entrada, (dashboard) com planos e telas, saude/
├── components/
│   ├── layout/          shell: menu, gaveta móvel, topo, navegação entre telas
│   ├── shared/          campos de moeda e percentual, tabela editável, cartões
│   └── ui/              componentes base (shadcn/ui sobre Base UI)
├── engine/              motor de cálculo puro, tabelas da planilha e testes golden
├── features/            domínios: entrada, estratégico, mercado, financeiro, plano
├── stores/              estado do plano em edição (Zustand)
└── lib/                 etapas, formatadores pt-BR, utilitários
backend/
├── src/criarce/
│   ├── login/           Google, e-mail e senha, sessões e Bearer
│   ├── planos/          rotas, schema (Pydantic) e repositório
│   ├── seguranca/       chaves, cifra e contas
│   ├── operacao/        comandos migrar, importar e vincular
│   └── *.py             app, configuração, banco, idempotência, portfólio e erros
├── migracoes/           migrações SQL do banco, aplicadas pelo `db:migrar`
└── tests/               suíte Python e casos de paridade com o TypeScript
docker/                  configuração do Nginx, do PostgreSQL e do pgAdmin
scripts/                 smoke da stack, plano de exemplo e geradores
reference/               planilha original, fórmulas exportadas e cenários golden
docs/                    cálculos, tokens, guia, design e planos
```

**Decisões que sustentam a arquitetura**

- **Uma fonte para os números.** Telas nunca recalculam; leem `resultado` do store, produzido por `calcularPlano`.
- **Uma API, um dono dos dados.** Só a FastAPI acessa o banco e as chaves. No navegador, `ClientePlanos` escolhe entre a API e o `localStorage` (demonstração estática).
- **Sessão e Bearer.** A interface troca o cookie de sessão por um Bearer de 10 minutos em `POST /auth/token`. As rotas de planos aceitam apenas o Bearer, conferido com a sessão a cada pedido: sair vale na hora.
- **Validação nas duas pontas.** Os schemas Zod validam os formulários, e os modelos Pydantic, o corpo das requisições. Casos de paridade no CI conferem que os dois aceitam e recusam o mesmo.
- **Escrita segura.** Conteúdo, versão, histórico e auditoria na mesma transação. Ids validados contra path traversal.
- **Isolamento por conta.** Cada consulta aos planos roda com um papel restrito, e a RLS do PostgreSQL limita as linhas à conta da sessão. Detalhes na [política de idempotência](docs/superpowers/specs/2026-12-22-politica-idempotencia-criarce.md).

## API

Todos os endpoints são da FastAPI, em `backend/src/criarce/`. Na stack Docker, o Nginx os serve em `http://localhost:8080`; com `npm run dev`, o Next.js os encaminha a partir de `http://localhost:3000`.

| Endpoint | Para que serve | Acesso |
| --- | --- | --- |
| `GET /api/health` | Saúde da API e nome da réplica que respondeu | Público |
| `GET /api/entrada` | Startups da vitrine e se o login por e-mail está ativo | Público |
| `GET /api/plans` | Listar os planos da conta | Bearer |
| `POST /api/plans` | Criar um plano, com `{ "nome": "..." }` | Bearer e `Idempotency-Key` |
| `GET /api/plans/{plano_id}` | Abrir um plano | Bearer |
| `PATCH /api/plans/{plano_id}/sections/{secao}` | Gravar uma seção do plano | Bearer e `Idempotency-Key` |
| `GET /auth/google` | Iniciar o login com Google | Público |
| `GET /auth/google/callback` | Receber o retorno do Google e abrir a sessão | Só o Google |
| `POST /auth/email` | Enviar o código de login por e-mail | `Origin` do app |
| `POST /auth/email/verificar` | Conferir o código, abrir a sessão e, se enviada, gravar a senha | `Origin` do app |
| `POST /auth/senha` | Entrar com e-mail e senha | `Origin` do app |
| `POST /auth/token` | Trocar o cookie de sessão por um Bearer de 10 minutos | Cookie de sessão e `Origin` do app |
| `POST /auth/logout` | Encerrar a sessão | Cookie de sessão e `Origin` do app |

As três rotas de login por e-mail respondem 404 sem `RESEND_API_KEY`. A `Idempotency-Key` tem de 16 a 128 caracteres, e reenviar a mesma chave com o mesmo conteúdo não duplica a gravação.

**Documentação interativa.** Com `npm run dev:api`, o Swagger abre em `http://127.0.0.1:8000/docs`, e o esquema OpenAPI, em `/openapi.json`. Os dois ficam desligados nos containers. O "Try it out" grava no banco definido em `DATABASE_URL`.

## Motor de cálculo

- Ordem de dependência: investimento e pessoal, faturamento e custos, tributos, financiamento, DRE, projeção de 5 anos e indicadores.
- **Golden master:** três cenários (Simples, Lucro Presumido e MEI) recalculados pelo Excel; cada célula é comparada com `toBeCloseTo(valor, 2)`.
- **Fidelidade acima de correção:** erros conhecidos da planilha (ICMS do Paraná, limite do MEI de R$ 81 mil, datas somadas em dias) são reproduzidos e documentados em [`docs/calculos.md`](docs/calculos.md), cada regra com sua célula de origem.
- Razões indefinidas viram `null` e aparecem como `n/d`; o motor nunca devolve `NaN` nem lança erro para um plano válido.

## Design system

- **Marca:** logo original do CriarCE, azul `#2AAAE2`, verde Ceará `#0F8E4A` e o vermelho da marca reservado ao logo.
- **Tokens:** primitivos e semânticos por tema em [`docs/tokens.json`](docs/tokens.json). As cores são espelhadas em `src/app/globals.css`, e as durações e a pílula são aplicadas por classes do Tailwind; componentes usam só tokens semânticos.
- **Temas:** entrada sempre preta, como o portfólio; app claro por padrão, com tema escuro opcional.
- **Movimento:** curva `cubic-bezier(.4,0,.2,1)`, durações de 150 a 700 ms, tudo desligado com `prefers-reduced-motion`.
- **Responsivo:** verificado em 360, 768, 1024 e 1440 px; abaixo de 1024 px o menu vira gaveta e as ações ficam fixas no rodapé.

## Boas práticas

**Código**
- TypeScript `strict`, sem `any`, e Python com `mypy --strict`; nomes de domínio em português (linguagem ubíqua), termos de framework em inglês.
- Funções curtas, early returns, ternário só em linha única e nunca aninhado.
- Uma responsabilidade por arquivo; regras de negócio no motor, não nos componentes.

**Testes**
- TDD nas mudanças de comportamento: teste que falha, implementação mínima, teste verde.
- Mudança no motor exige teste golden ou derivação manual documentada no próprio teste.
- Antes de abrir PR: `npm run test`, `npm run lint`, `npm run typecheck` e `npm run build` limpos e, se `backend/` mudou, `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`.

**Interface e acessibilidade**
- Contraste WCAG AA (verificado em `tokens.test.ts`), foco visível, alvos de toque de 44 px.
- Todo campo com rótulo; erros anunciados com `aria-invalid` e `role="alert"`.
- Texto da interface em português do Brasil, sem travessão; moeda `R$ 1.234,56`, percentual `12,50%`.

**Segurança**
- Nenhum segredo no repositório; configuração por variáveis de ambiente.
- Entrada validada com Pydantic na API; ids de plano restritos a `[a-zA-Z0-9_-]`.

## Fluxo de contribuição

1. Crie uma branch a partir de `main` (`feat/...`, `fix/...`, `docs/...`).
2. Commits pequenos e descritivos, em português.
3. Abra um pull request com o que mudou, por quê e como foi verificado.
4. `main` é protegida (somente leitura, inclusive para administradores): o merge exige liberar a proteção e reativá-la em seguida.

## Contribuidores

- [Ayslan Regino](https://github.com/ayslans)
- [Bryan S. Sousa](https://github.com/bryandefender)
- [Lucas-Leite](https://github.com/Lucas-Leite)

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [`docs/calculos.md`](docs/calculos.md) | Cada fórmula do motor, com id e célula de origem |
| [`docs/tokens.json`](docs/tokens.json) | Tokens de cor, tipografia e movimento |
| [`docs/guia-desenvolvimento.md`](docs/guia-desenvolvimento.md) | Guia de desenvolvimento e stack |
| [`docs/troca-backend.md`](docs/troca-backend.md) | Roteiro de troca do backend para a FastAPI e de volta |
| [`docs/superpowers/specs/`](docs/superpowers/specs/) | Documentos de design |
| [`docs/superpowers/plans/`](docs/superpowers/plans/) | Planos de implementação |

## Limitações conhecidas

- **Sem papéis:** cada pessoa vê só os próprios planos, inclusive consultores; papéis e envio ao consultor ficam para uma próxima etapa.
- **Versões sem prazo de retenção:** no banco, cada salvamento automático grava uma versão completa e cifrada do plano, e nenhuma é apagada. O banco cresce com o uso.
- **Chave mestra sem troca:** ainda não há comando para substituí-la. Proteja o arquivo e o backup dele.
- **Senha do `criarce_app` em extensões:** o `db:migrar` a mantém fora do log do PostgreSQL, mas `pg_stat_statements` ou `pgaudit`, se ativadas, podem registrá-la.
- **Legislação da planilha:** regras tributárias desatualizadas são mantidas por fidelidade e listadas em `docs/calculos.md`.

---

<div align="center">

Governo do Ceará · Secitece · CriarCE

<sub>Fotos e nomes das startups do portfólio usados com autorização. Repositório público.</sub>

</div>
