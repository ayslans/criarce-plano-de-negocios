# Plano de Implementação: OAuth 2.0 com Google e Persistência em PostgreSQL

Este documento serve como especificação técnica executável para a implementação do fluxo **OAuth 2.0 (Authorization Code Flow com PKCE)** utilizando o Google como provedor de identidade e **PostgreSQL** para persistência segura de usuários e tokens.

---

## 1. Visão Geral da Arquitetura

O fluxo segue as recomendações atuais de segurança (OAuth 2.1 / RFC 7636):
- **Separação de Identidade:** Os dados do perfil do usuário (`users`) são desacoplados dos vínculos de autenticação (`oauth_accounts`), permitindo múltiplos provedores no futuro.
- **Proteção contra CSRF e Interceptação:** Uso obrigatório de `state` e `PKCE` (`code_verifier` / `code_challenge` com `S256`) armazenados em cookies temporários `HttpOnly`.
- **Segurança em Repouso:** `access_token` e `refresh_token` são criptografados com **AES-256-GCM** antes de serem gravados no banco de dados.

---

## 2. Pré-requisitos e Variáveis de Ambiente

A aplicação deve validar a presença e o formato dessas variáveis na inicialização (*fail-fast*). Caso alguma esteja ausente, o processo deve ser encerrado com uma mensagem de erro clara.

| Variável | Descrição | Exemplo |
| :--- | :--- | :--- |
| `GOOGLE_CLIENT_ID` | ID do cliente OAuth gerado no Google Cloud Console | `123456-abc.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | Chave secreta do cliente OAuth | `GOCSPX-...` |
| `GOOGLE_REDIRECT_URI` | URL exata de callback cadastrada no Google Cloud | `http://localhost:3000/auth/google/callback` |
| `DATABASE_URL` | String de conexão com o PostgreSQL | `postgres://user:pass@localhost:5432/app` |
| `TOKEN_ENCRYPTION_KEY` | Chave hexadecimal de 32 bytes (64 caracteres hex) para AES-256-GCM | `9f86d081884c7d65...` |
| `SESSION_SECRET` | Segredo para assinatura de cookies de sessão ou JWT | `chave-secreta-longa-e-aleatoria` |
| `APP_FRONTEND_URL` | URL de redirecionamento pós-login | `http://localhost:5173/dashboard` |

---

## 3. Modelagem do Banco de Dados (PostgreSQL)

Criar uma migration para estruturar as tabelas abaixo. A extensão `pgcrypto` (ou `gen_random_uuid()` nativo do PostgreSQL 13+) deve estar disponível.

```sql
-- 1. Tabela principal de usuários
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    name VARCHAR(255),
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabela de vínculos OAuth (Relação 1:N com users)
CREATE TABLE IF NOT EXISTS oauth_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,               -- ex: 'google'
    provider_account_id VARCHAR(255) NOT NULL,   -- claim 'sub' do Google
    access_token_encrypted TEXT,
    refresh_token_encrypted TEXT,
    token_expires_at TIMESTAMPTZ,
    scope TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_provider_account UNIQUE (provider, provider_account_id)
);

CREATE INDEX IF NOT EXISTS idx_oauth_accounts_user_id ON oauth_accounts(user_id);
```

---

## 4. Camada de Segurança e Utilitários

Antes de implementar os endpoints, o agente deve criar os seguintes módulos auxiliares:

### 4.1. Criptografia de Tokens (`crypto_utils`)
- **Algoritmo:** `AES-256-GCM`.
- **Encrypt:** Gera um IV aleatório de 12 bytes por operação, criptografa o texto e retorna uma string serializada contendo `iv:authTag:ciphertext` (em base64 ou hex).
- **Decrypt:** Faz o parse de `iv:authTag:ciphertext`, valida a `authTag` e retorna o texto original.
- **Regra:** Nunca gravar ou logar tokens em texto puro.

### 4.2. Gerador PKCE e State (`oauth_utils`)
- `generateState()`: Gera 32 bytes aleatórios criptograficamente seguros em formato hexadecimal.
- `generatePKCE()`:
  - `code_verifier`: String aleatória URL-safe (43 a 128 caracteres).
  - `code_challenge`: `BASE64URL(SHA256(code_verifier))`.

---

## 5. Especificação dos Endpoints

### 5.1. `GET /auth/google` (Início da Autenticação)
1. Gera `state`, `code_verifier` e `code_challenge`.
2. Armazena `state` e `code_verifier` em um cookie temporário assinado/criptografado com as flags:
   - `HttpOnly: true`
   - `Secure: true` (em produção / HTTPS)
   - `SameSite: Lax`
   - `Max-Age: 600` (10 minutos)
3. Monta a URL de autorização do Google (`https://accounts.google.com/o/oauth2/v2/auth`) com os query params:
   - `client_id`: `GOOGLE_CLIENT_ID`
   - `redirect_uri`: `GOOGLE_REDIRECT_URI`
   - `response_type`: `code`
   - `scope`: `openid email profile`
   - `state`: `<state_gerado>`
   - `code_challenge`: `<code_challenge_gerado>`
   - `code_challenge_method`: `S256`
   - *(Opcional - apenas se precisar de acesso offline a APIs do Google)*: `access_type=offline` e `prompt=consent`.
4. Responde com HTTP `302 Found` redirecionando para a URL montada.

### 5.2. `GET /auth/google/callback` (Troca de Código e Persistência)
1. **Verificação de Erros do Provedor:** Se `error` estiver presente na query string (ex.: usuário cancelou), limpar o cookie temporário e redirecionar para a tela de login com mensagem de erro.
2. **Validação de State e PKCE:**
   - Ler `code` e `state` da query string.
   - Ler `state` e `code_verifier` do cookie temporário.
   - Se o cookie não existir ou `query.state !== cookie.state`, abortar imediatamente com HTTP `400` ou `403`.
3. **Troca do Código por Tokens:**
   - Fazer requisição `POST` para `https://oauth2.googleapis.com/token` (`Content-Type: application/x-www-form-urlencoded`) com:
     - `code`
     - `client_id`
     - `client_secret`
     - `redirect_uri`
     - `code_verifier`
     - `grant_type=authorization_code`
4. **Validação de Identidade:**
   - Validar o `id_token` retornado (verificando assinatura JWKS do Google, `aud === GOOGLE_CLIENT_ID`, `iss` e `exp`) **ou** consultar `https://openidconnect.googleapis.com/v1/userinfo` enviando `Authorization: Bearer <access_token>`.
   - Extrair: `sub`, `email`, `email_verified`, `name`, `picture`.
5. **Persistência Transacional no PostgreSQL:**
   Executar dentro de uma transação (`BEGIN ... COMMIT`):
   - Criptografar `access_token` e (se presente) `refresh_token`.
   - Calcular `token_expires_at = NOW() + expires_in`.
   - Consultar `oauth_accounts` por `provider = 'google'` e `provider_account_id = sub`.
   - **Caso A (Vínculo já existe):**
     - Atualizar `access_token_encrypted`, `token_expires_at`, `scope` e `updated_at`.
     - Atualizar `refresh_token_encrypted` **somente** se um novo `refresh_token` foi retornado pelo Google (nunca sobrescrever um valor existente com `NULL`).
     - Atualizar `name` e `avatar_url` na tabela `users` se necessário.
   - **Caso B (Vínculo não existe):**
     - Verificar se já existe um usuário em `users` com o mesmo `email`.
     - Se existir e `email_verified === true`: reutilizar o `user.id`. (Se `email_verified === false`, abortar por segurança contra *account takeover*).
     - Se não existir: inserir novo registro em `users` e obter o `id`.
     - Inserir o novo registro em `oauth_accounts` vinculado ao `user.id`.
6. **Emissão de Sessão:**
   - Limpar o cookie temporário de `state`/`code_verifier`.
   - Criar a sessão da aplicação (Cookie de sessão `HttpOnly`, `Secure`, `SameSite=Lax` ou JWT em cookie `HttpOnly`).
   - Redirecionar (`302`) para `APP_FRONTEND_URL`.

### 5.3. `POST /auth/logout` (Encerramento de Sessão)
1. Invalidar a sessão no backend (se houver tabela de sessões ou blacklist).
2. Limpar o cookie de sessão definindo `Max-Age=0`.
3. Retornar HTTP `200 OK` ou `204 No Content`.

---

## 6. Renovação Automática de Token (Opcional)

Necessário apenas se a aplicação consumir APIs do Google (Calendar, Drive, Gmail) em nome do usuário após o login:
1. Criar função `getValidGoogleAccessToken(userId)`.
2. Buscar o registro em `oauth_accounts` para `provider = 'google'`.
3. Se `token_expires_at` estiver a mais de 5 minutos de expirar, descriptografar e retornar `access_token_encrypted`.
4. Caso contrário, descriptografar `refresh_token_encrypted` e enviar `POST` para `https://oauth2.googleapis.com/token` com `grant_type=refresh_token`.
5. Criptografar o novo `access_token`, atualizar `token_expires_at` no PostgreSQL e retornar o novo token.

---

## 7. Tratamento de Erros e Edge Cases

- **Reuso de `code`:** O código do Google é de uso único. Tratar erros `400 invalid_grant` retornando uma mensagem amigável para o usuário tentar novamente.
- **Falha de rede com o Google:** Configurar timeout nas requisições HTTP (ex.: 5 a 10 segundos) e retornar HTTP `502 Bad Gateway` ou `503 Service Unavailable`.
- **Concorrência no primeiro login:** Como `email` e `(provider, provider_account_id)` possuem constraints `UNIQUE`, tratar violações de unicidade (`23505` no PostgreSQL) ou usar `ON CONFLICT` dentro da transação.

---

## 8. Checklist de Validação do Agente

Antes de finalizar a implementação, o agente deve executar e confirmar todos os itens abaixo:

- [ ] **Fail-fast:** Aplicação recusa iniciar se alguma variável de ambiente obrigatória estiver ausente.
- [ ] **Migrations:** Tabelas `users` e `oauth_accounts` criadas com sucesso no PostgreSQL, incluindo índices e constraints `UNIQUE`.
- [ ] **Primeiro Login:** Cria 1 registro em `users` e 1 em `oauth_accounts`; redireciona para o frontend com cookie de sessão válido.
- [ ] **Login Subsequente:** Não duplica registros; atualiza `access_token_encrypted` e `updated_at`, preservando `refresh_token_encrypted`.
- [ ] **Proteção CSRF:** Callback com `state` ausente ou divergente retorna `400`/`403` sem realizar escritas no banco.
- [ ] **Criptografia:** Consulta direta no PostgreSQL confirma que `access_token_encrypted` e `refresh_token_encrypted` não estão em texto puro.
- [ ] **Logout:** Remove o cookie de sessão e impede acesso subsequente a rotas protegidas.