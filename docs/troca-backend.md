# Troca do backend para a FastAPI

Roteiro para atualizar a stack `criarce` desta máquina, em que a API sai do Next.js e passa para a FastAPI, e para voltar à versão anterior. O banco e as chaves são os mesmos nas duas versões: nenhum dado é convertido, e o que uma grava a outra abre. A exceção é a migração `0009`, aplicada na troca: ela apaga do banco os tokens do Google.

Os comandos foram executados antes em uma stack de teste (projeto `criarce-teste`, com dados fictícios e outra porta), menos os da migração `0009`. Os [resultados](#resultados-do-ensaio) estão no fim.

**Onde rodar.** Tudo na pasta do projeto. Os blocos `powershell` são do PowerShell, e os blocos `bash`, do WSL: digite `wsl` no PowerShell, na mesma pasta, para abri-lo. Rode os passos na ordem e só siga se o anterior terminou sem erro. Se você mudou `POSTGRES_USER` ou `POSTGRES_DB` no `.env`, troque `criarce` nos comandos do banco.

**Leia este roteiro no GitHub ou em uma cópia fora do projeto:** a versão anterior não tem este arquivo, e ele some da pasta no começo da [volta](#volta). O passo 3 guarda uma cópia em `~/criarce-backup`.

**Se parar entre os passos 3 e 6, faça a [volta](#volta).** O app continua no ar, mas a pasta e as imagens já estão na versão nova: o próximo reinício o deixaria sem login e sem planos.

**Nunca use `docker compose down -v`:** ele apaga o banco e as chaves.

**Até concluir a troca, evite reiniciar a máquina, o WSL ou o Docker com esta pasta na versão nova.** O Nginx em uso lê o `docker/nginx.conf` da pasta ao iniciar, e a versão nova dele aponta para uma API que ainda não existe na stack atual.

## Troca

### 1. Backup do banco e das chaves

O app continua no ar. O banco e a chave `mestra` formam um par: um não serve sem o outro. Faça este backup antes da migração `0009`: a exclusão dos tokens do Google não pode ser desfeita, e só o backup os guarda.

```bash
(
set -eu
umask 077
pasta=~/criarce-backup/$(date +%Y%m%d-%H%M%S)-antes-fastapi
mkdir -p "$pasta"
docker compose -p criarce exec -T postgres pg_dump -U criarce -Fc criarce > "$pasta/banco.dump"
docker compose -p criarce run --rm --no-deps -T migrar tar -C /app/data -cf - chaves > "$pasta/chaves.tar"
for chave in mestra senha-app; do
  tar -tf "$pasta/chaves.tar" | grep -x "chaves/$chave" > /dev/null || { echo "BACKUP INCOMPLETO: falta chaves/$chave em $pasta" >&2; exit 1; }
done
echo "Backup completo em $pasta"
)
```

Guarde essa pasta em local protegido: ela dá acesso a todos os planos.

### 2. Guardar as imagens atuais

A volta usa estas etiquetas e dispensa um novo build. Elas saem dos containers em uso, e uma etiqueta que já existe é mantida.

```bash
(
set -eu
for servico in app migrar; do
  docker image inspect "criarce-$servico:antes-fastapi" > /dev/null 2>&1 ||
    docker tag "$(docker inspect -f '{{.Image}}' "criarce-$servico-1")" "criarce-$servico:antes-fastapi"
done
docker image ls --filter reference='criarce-*:antes-fastapi'
)
```

A lista precisa mostrar `criarce-app` e `criarce-migrar`. Enquanto quiser poder voltar, não use `docker image prune -a`: ele apaga essas imagens.

### 3. Código novo

```powershell
git switch main
git pull --ff-only
```

```bash
cp docs/troca-backend.md ~/criarce-backup/
```

O `build-local.bat`, que fica fora do projeto, sobe só o Next.js com `next start` e deixa de servir para abrir o app: a versão nova precisa da API. Use a stack Docker.

### 4. Build, com o app no ar

```bash
docker compose -p criarce build
```

### 5. Conferir o backup

O backup é restaurado em um banco à parte, `criarce_conferencia`, e a versão nova o abre com as chaves do próprio backup. O banco em uso não muda.

```bash
(
set -eu
pasta=$(ls -d ~/criarce-backup/*-antes-fastapi | tail -n 1)
echo "Conferindo $pasta"
docker compose -p criarce exec -T postgres dropdb -U criarce --if-exists criarce_conferencia
docker compose -p criarce exec -T postgres createdb -U criarce criarce_conferencia
docker compose -p criarce exec -T postgres pg_restore -U criarce -d criarce_conferencia --single-transaction < "$pasta/banco.dump"
docker compose -p criarce run --rm --no-deps -T migrar sh -c 'tar -C /tmp -xf - && CHAVES_DIR=/tmp/chaves DATABASE_URL="${DATABASE_URL%/*}/criarce_conferencia" python -m criarce.operacao migrar' < "$pasta/chaves.tar"
for banco in criarce criarce_conferencia; do
  docker compose -p criarce exec -T postgres psql -U criarce -d "$banco" -tA -c "select current_database(), count(*) as planos, (select count(*) from entities.entity_versions) as versoes from entities.entity_registry"
done
docker compose -p criarce exec -T postgres dropdb -U criarce criarce_conferencia
)
```

Siga só se aparecer `Migrações aplicadas: 1.` (a `0009`; `0` se o banco já a tinha) e `Chaves conferidas.`, com `0 com falha`, e se as duas últimas linhas trouxerem os mesmos números. Eles só diferem se alguém gravou depois do backup.

### 6. Trocar

Antes, em cada aba aberta do app, espere aparecer que o plano foi salvo e feche a aba. Uma aba carregada na versão anterior não grava na nova.

```bash
(
set -eu
docker compose -p criarce up -d --wait
docker compose -p criarce restart nginx
docker compose -p criarce ps
)
```

O `restart nginx` é obrigatório. O Compose não recria o Nginx quando só o arquivo de configuração muda, e sem ele `/api` e `/auth` continuam indo para o Next.js, que não os atende mais.

### 7. Verificar

```bash
docker compose -p criarce logs --no-log-prefix migrar
curl -si http://localhost:8080/api/health | grep -iE '^(HTTP|x-upstream)'
curl -si http://localhost:8080/entrar | grep -iE '^(HTTP|x-upstream)'
```

Esperado: no log, `Chaves conferidas.` com `0 com falha`; `200` nos dois endereços, com `X-Upstream` terminado em `:8000` (a API) no primeiro e em `:3000` (o Next.js) no segundo.

No navegador, abra `http://localhost:8080/planos`. A sessão continua, sem novo login. Abra um plano, confira o conteúdo, altere um campo, espere salvar e recarregue a página.

## Sinais de problema

| Sinal | O que fazer |
| --- | --- |
| O `up` termina com erro | `docker compose -p criarce ps -a` mostra quem parou, e `docker compose -p criarce logs migrar api`, o motivo. O app fica fora do ar até a correção ou a [volta](#volta) |
| `X-Upstream` de `/api/health` termina em `:3000`, ou o app responde que não foi possível concluir | Falta o `docker compose -p criarce restart nginx` |
| O log diz que a chave mestra está ausente ou é de outro banco | Não gere outra chave. Volte à versão anterior e confira o volume `criarce-chaves` |
| Um plano não abre ou aparece diferente | Volte à versão anterior e abra o mesmo plano nela. O backup do passo 1 fica como último recurso |

## Volta

A volta não restaura o backup: o banco segue o mesmo, e o que foi gravado pela FastAPI continua lá. Feche as abas do app, como no passo 6.

**Após a migração `0009`, devolva antes as colunas que ela apagou.** O login com Google da versão anterior grava nelas. Sem este comando, essa versão só aceita login por e-mail, que depende de `RESEND_API_KEY`. As colunas voltam vazias, e cada login com Google grava um token novo. O comando pode rodar com o app no ar:

```bash
docker compose -p criarce exec -T postgres psql -U criarce -d criarce -v ON_ERROR_STOP=1 -c '
  alter table oauth_accounts
    add column if not exists access_token_encrypted text,
    add column if not exists refresh_token_encrypted text,
    add column if not exists token_expires_at timestamptz,
    add column if not exists scope text'
```

As sessões abertas continuam valendo. Mantenha a linha `TOKEN_ENCRYPTION_KEY` no `.env` enquanto a volta interessar, porque a versão anterior não inicia o login sem ela.

```powershell
git switch --detach ed3f192
```

```bash
(
set -eu
docker tag criarce-app:antes-fastapi criarce-app:latest
docker tag criarce-migrar:antes-fastapi criarce-migrar:latest
docker compose -p criarce up -d --no-build --wait --remove-orphans
docker compose -p criarce restart nginx
docker compose -p criarce ps
)
```

Se as imagens `antes-fastapi` não existirem mais, troque as duas linhas `docker tag` por `docker compose -p criarce build`, que refaz a versão anterior a partir do código dela.

O `--remove-orphans` retira os containers da API, que não existem na versão anterior. Para verificar, abra um plano no navegador: `curl -si http://localhost:8080/api/health` passa a trazer `X-Upstream` terminado em `:3000`.

**Trocar de novo.** Repita o roteiro desde o passo 1. O build do passo 4 é necessário, porque a volta devolveu às imagens a versão anterior, e é rápido, porque reaproveita o anterior. A migração `0009` não roda outra vez: se você devolveu as colunas na volta, apague-as depois da troca, com os tokens gravados nesse intervalo.

```bash
docker compose -p criarce exec -T postgres psql -U criarce -d criarce -v ON_ERROR_STOP=1 -c '
  alter table oauth_accounts
    drop column if exists access_token_encrypted,
    drop column if exists refresh_token_encrypted,
    drop column if exists token_expires_at,
    drop column if exists scope'
```

**Restaurar o backup** só é preciso se os dados do banco se perderem, e descarta o que foi gravado depois dele. Use o bloco de restauração em [Containers, no guia de operação](operacao.md#containers), ensaiado com a versão nova no ar. Para terminar na versão anterior, restaure primeiro e faça a volta em seguida.

## Resultados do ensaio

Em 23/12/2026, no projeto `criarce-teste`, da `main` em `ed3f192` para esta versão, com os mesmos volumes. O código da imagem em uso na stack `criarce` foi comparado arquivo a arquivo e é o de `ed3f192`. Em cada etapa, o JSON completo do plano foi comparado com o esperado. O ensaio é anterior à migração `0009`: ela e os dois comandos de colunas da [volta](#volta) foram testados só em um banco à parte.

| Etapa | Resultado | Tempo |
| --- | --- | --- |
| Backup do banco e das chaves | Completo | 2 s |
| Build com o app no ar | O plano segue abrindo na versão anterior | 68 s |
| Conferência do backup | Chave e banco conferem, mesma contagem de planos e versões | 7 s |
| Troca | Sessão mantida sem novo login, plano idêntico, seção gravada pela FastAPI | 12 s fora do ar |
| Volta | A gravação da FastAPI aparece, e outra pelo TypeScript funciona | 12 s fora do ar |
| Segunda troca | Plano idêntico, com as gravações das duas versões | |
| Reenvio com a mesma `Idempotency-Key` depois de cada passagem | Mesma resposta, sem duplicar; com outro conteúdo, 409 | |
| Entre o `up` e o `restart nginx` | Leituras e gravações de planos recebem 500, e nada é gravado | |
| Aba da versão anterior gravando na nova | 401, e nada é gravado | |
| Restauração com o banco e as chaves apagados | Plano idêntico ao do backup | 19 a 23 s |

Os tempos são de um banco pequeno, com a máquina sem outras tarefas pesadas. Com pouca memória livre, build e troca demoram mais.
