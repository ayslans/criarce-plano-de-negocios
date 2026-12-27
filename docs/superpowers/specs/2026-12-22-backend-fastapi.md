# Backend em FastAPI com Bearer: especificação

## 1. Objetivo

Todo o backend do CriarCE passa a ser uma aplicação FastAPI. O Next.js fica com a interface, e o navegador fala com a API por `Authorization: Bearer`. O preenchimento assistido por IA nasce dentro dessa mesma API, depois da migração.

Para quem usa o app, nada muda: mesmas telas, mesmos endereços, mesma sessão e os mesmos planos.

## 2. Decisões

**Do responsável pelo produto (22/12/2026):** FastAPI com Bearer, para todo o backend.

**Técnicas, propostas:**

1. **Uma só API, em `backend/`.** Login, planos e IA são módulos do mesmo serviço. A API de IA separada, prevista antes, deixa de existir, e com ela o token interno.
2. **Endereços preservados.** `/api/*` e `/auth/*` continuam na mesma origem. O Nginx os envia à FastAPI e o restante ao Next.js. Não há CORS, e a URL de retorno cadastrada no Google não muda.
3. **Bearer curto em memória, sessão em cookie `HttpOnly`.** Ver a seção 3.
4. **Mesmo banco, sem conversão de dados.** Tabelas, papéis, RLS, cifra e pasta de chaves ficam como estão. Isso permite voltar à versão anterior sem perder planos.
5. **SQL direto com `asyncpg`.** São poucas consultas, já escritas para PostgreSQL. As migrações SQL existentes são mantidas, com o mesmo registro (`drizzle.__drizzle_migrations`), e aplicadas por um comando Python.
6. **Dois schemas do plano, com paridade testada.** O Zod segue no navegador, em formulários, cálculo e demonstração. A API valida com Pydantic. Casos gerados pelo Zod são conferidos pelo Pydantic no CI, e qualquer diferença reprova.
7. **O motor de cálculo não muda.** Ele roda no navegador.
8. **Banco obrigatório.** O modo sem banco, com planos em arquivo, sai. A importação desses arquivos continua.

## 3. Autenticação

| Item | Regra |
| --- | --- |
| Login | Google, senha ou código por e-mail criam a sessão de 7 dias, como hoje, no cookie `HttpOnly` |
| `POST /auth/token` | Confere origem e cookie. Devolve `{ "access_token", "token_type": "bearer", "expires_in": 600, "conta" }`, com o identificador do usuário em `conta` |
| Token | JWT HS256, 10 minutos, com `iss`, `aud`, `sub` (usuário), `sid` (hash da sessão), `iat` e `exp` |
| Chave do token | `HMAC-SHA256(SESSION_SECRET, "criarce\|bearer\|v1")` |
| `/api/*` | Só aceita o Bearer; o cookie sozinho recebe 401. A cada pedido a sessão também é conferida no banco: sair invalida o token na hora |
| No navegador | O token fica só em memória, nunca em `localStorage` |
| Renovação | Um minuto antes de vencer, ao voltar para a aba, e uma vez após um 401 |

O cookie permanece porque é o que mantém a pessoa conectada ao recarregar a página sem deixar uma credencial longa ao alcance de scripts. As rotas que o usam continuam exigindo a origem do app.

Rotas públicas: `/api/health`, `/api/entrada` (portfólio e se há login por e-mail) e as de login.

## 4. O que precisa ser idêntico

- Derivação de chaves, hash da conta e do plano, envelope AES-256-GCM com gzip, contexto (AAD), hash de senha scrypt, HMAC do código, cifra dos tokens do Google e hash do token de sessão.
- Impressão canônica do pedido, para que um reenvio iniciado antes da troca seja reconhecido.
- Datas em `AAAA-MM-DDTHH:MM:SS.mmmZ`: a interface as compara como texto.
- Códigos HTTP, mensagens e o cabeçalho `Retry-After`.
- Logs sem conteúdo de plano, e-mail, token, `code` do Google ou parâmetro de consulta.

## 5. Entrega em três PRs

1. **API em paralelo.** A FastAPI fica completa e testada, sem tráfego. O app em uso não muda.
2. **Troca.** Interface com Bearer, Nginx e Compose apontando para a API.
3. **Limpeza.** Remoção do backend TypeScript, depois de um período de uso definido pelo responsável.

Voltar atrás, até o PR 3, é reimplantar a versão anterior: o banco é compatível nos dois sentidos.

## 6. Efeitos a conhecer

- O `build-local.bat` hoje sobe só o Next.js. Depois da troca, ele precisa subir a stack Docker, ou o app abre sem login e sem planos.
- As chaves do Google, do Resend e de sessão saem do container do Next.js e ficam só na API.
- A demonstração do GitHub Pages não muda.
- Os tickets 47, 48 e 49 (retenção e troca da chave mestra) mexem no backend e devem ser feitos já em Python, depois da troca. Os de cálculo não são afetados.

## 7. Fora do escopo

Papéis de acesso, envio ao consultor, troca do banco, mudança de telas e tokens para aplicativos de terceiros.
