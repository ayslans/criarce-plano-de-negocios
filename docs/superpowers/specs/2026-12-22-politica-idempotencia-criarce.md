# Política de idempotência aplicada ao CriarCE

Adapta a [política normativa](2026-12-22-politica-idempotencia.md) (a "política") ao CriarCE. Onde este documento decide algo diferente, vale este documento; no resto, vale a política.

## Decisões do usuário

1. A chave secreta fica em **arquivo no servidor**, fora do banco e do `.env`.
2. O escopo é **adaptado ao app**: todas as tabelas, RLS, idempotência, versões, transações e auditoria aplicados aos planos, com os 9 critérios testados. Ficam para quando houver uso: worker de envio, telas de aprovação, mesclagem de duplicados e anonimização.
3. **Nomes de plano iguais são permitidos.** Só o reenvio da mesma ação deixa de criar outro plano.

## Identidade e chaves

- `data/chaves/mestra` guarda 32 bytes em hexadecimal; `data/chaves/senha-app`, a senha do login de banco do app. A pasta muda com `CHAVES_DIR` (caminho, não segredo).
- **Só `npm run db:migrar` gera chaves**, e só quando o banco ainda não tem a impressão de uma chave. `security.chave_mestra` guarda essa impressão (HMAC, irreversível). Com a impressão no banco e a chave ausente ou diferente, tanto a migração quanto o app param com erro claro. Sem essa conferência, uma chave nova mudaria o `account_hash` e a pessoa veria uma lista vazia.
- Da chave mestra saem, por HMAC-SHA256 com rótulo, uma chave de hash e uma chave de cifra. As duas nunca são a mesma.
- `account_hash` = HMAC da chave de hash sobre `v1|conta|<sujeito>`. O sujeito é o UUID de `users`, vindo da sessão autenticada. Com o login desativado, é o texto fixo `sem-login`.
- `security.accounts.kms_key_ref` guarda a DEK da conta (32 bytes aleatórios) cifrada com a chave de cifra. Não há KMS externo.

## Plano como entidade

- Um plano é uma linha de `entities.entity_registry`, com `entity_type = 'plano'`. A chave natural é o id do plano, então ids antigos que não são UUID continuam válidos. O `natural_key_hash` é o HMAC de `v1|plano|<id>`.
- O plano inteiro, inclusive nome e empresa, vai comprimido e cifrado em `pii_envelope` (AES-256-GCM com a DEK; dados autenticados: `account_hash|natural_key_hash|versão`). A versão entra para que um envelope antigo, copiado sobre um novo, não abra. `payload_jsonb` leva só `{"versaoSchema": n}`.
- `request_hash`, `canonical_fingerprint` e os hashes de estado do ledger são HMAC-SHA256 com a DEK da conta, cada domínio com o próprio prefixo. O conteúdo é previsível, como o nome de um plano, e um SHA-256 simples permitiria confirmá-lo por dicionário a partir de uma cópia do banco.
- `canonical_fingerprint` cobre o plano sem as datas e com o id. Planos distintos nunca colidem, por causa da decisão 3.
- Cada gravação aceita incrementa `current_version` e grava o retrato em `entity_versions`.
- A lista de planos decifra os envelopes da conta e ordena por `atualizadoEm`.

## Execução

- Toda leitura e escrita roda em transação com `set local role app_agent_rw` e `set_config('app.account_hash', ..., true)`. O papel local mantém a RLS mesmo quando a conexão é de superusuário (desenvolvimento e testes).
- O app em container conecta como `criarce_app`: login sem superusuário, sem `BYPASSRLS` e sem `DELETE`.
- Claim, efeito, ledger, chave concluída e auditoria ficam em **uma transação**. A segunda requisição simultânea espera no `insert ... on conflict` e devolve o resultado da primeira.
- `response_body` guarda só `{"entityId", "versao"}`. O replay remonta a resposta a partir de `entity_versions`, sem dado pessoal em texto claro e com o mesmo conteúdo da primeira resposta.
- `actor_type = 'user'` e `actor_id = <hash da sessão>`: a ligação de cada alteração com o login, antes em `plano_alteracoes`, passa para `ledger.transactions`. Sem login, `system` e `sem-login`.
- Recusas ficam registradas: chave reutilizada com outro conteúdo (409), plano inexistente (404, transação `rejected`), conta inativa (403) e corpo inválido (400).
- Falha inesperada desfaz tudo, inclusive o claim, e tenta registrar `error` na auditoria em transação própria.
- `outbox_events` existe, e o executor aceita um evento opcional. As gravações de plano não emitem eventos, porque não há envio externo.

## API e navegador

- `POST /api/plans` e `PATCH /api/plans/:id/sections/:section` exigem `Idempotency-Key`; ausente ou fora do formato, 400.
- O navegador mantém uma chave por URL enquanto a gravação não é confirmada. O mesmo conteúdo reenviado leva a mesma chave; conteúdo novo na mesma URL leva chave nova. Assim, voltar a um texto anterior nunca devolve um resultado antigo.

## Dados existentes

- `db:migrar` copia todos os planos das tabelas antigas para o novo formato, pelo mesmo executor, com chaves determinísticas: repetir não duplica. Planos sem dono vão para a conta `sem-login`. Um plano que não converte é avisado com o id e o motivo, continua intacto na tabela antiga e não muda o código de saída, porque um único plano com defeito ou uma conta suspensa não pode impedir o app inteiro de iniciar; falha nas migrações, nas chaves, no login ou na conexão termina com código 1.
- As tabelas antigas (`planos`, `plano_secoes`, `plano_avaliacoes`, `plano_alteracoes`) ficam intactas e fora do alcance do app. Elas permitem voltar à versão anterior e ainda contêm os dados em texto claro; apagá-las depende de decisão do usuário.
- A atribuição de dono em SQL deixa de funcionar. `npm run db:vincular -- <e-mail> <id>` copia o plano da conta `sem-login` para a pessoa e marca o original como `tombstoned`.

## Diferenças assumidas em relação à política

| Política | CriarCE |
| --- | --- |
| `app_migrator` como dono sem superusuário | A migração usa `POSTGRES_USER`, superusuário da stack; o app nunca usa essa credencial em container |
| `app_auditor_ro` | Não criado: não há consumidor |
| Decimais em escala fixa | Números entram no hash com 10 casas decimais |
| Pepper em KMS | Arquivo de chave em volume próprio |
