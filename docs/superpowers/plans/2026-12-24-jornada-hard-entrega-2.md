# Jornada Hard, entrega 2: plano de implementação

> **Para agentes:** executar com superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, uma tarefa por vez. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** dar à Jornada Hard os três papéis (startup, mentor e CriarCE), a equipe da startup com documentos comuns e o vínculo entre mentor e startup.

**Arquitetura:** o tipo da conta fica em `users` e é lido com a sessão a cada pedido. A equipe tem conta e chave próprias em `security.accounts`, e um só ponto (`abrir_conta`) decide qual conta vale. As telas novas são componentes que recebem dados e ações: no app, da API; no protótipo, da store local.

**Stack:** Next 16.5.3, React 19, Tailwind 4, TanStack Query, react-hook-form, zod 4; FastAPI, asyncpg, Pydantic 2, PostgreSQL 17. Nenhuma dependência nova.

**Especificação:** [`2026-12-24-jornada-hard-equipes-e-mentores.md`](../specs/2026-12-24-jornada-hard-equipes-e-mentores.md), aprovada em 24/12/2026. **Design system:** [`docs/design-system/`](../../design-system/README.md). **Tickets:** fase 11, [#118](https://github.com/ayslans/criarce-plano-de-negocios/issues/118). Os critérios de aceite completos estão em cada ticket; este plano registra as decisões que eles deixam ao executor.

## Restrições globais

- O código começa depois da validação da entrega 1 pelo CriarCE. A tarefa 1, de desenho, pode adiantar.
- Antes de cada tarefa, aplicar a skill `alinhar-design-system`.
- Ler o guia pertinente em `node_modules/next/dist/docs/` antes de escrever rota, metadados ou proxy.
- TypeScript `strict`, sem `any`. Python com `mypy --strict`. Retornos antecipados, funções curtas, ternário em linha única e nunca aninhado.
- Textos em português do Brasil, sem travessão. "IA", nunca "AI". Exemplos e testes só com dados fictícios.
- Contraste WCAG AA, foco visível, alvos de 44 px, uso completo por teclado, movimento desligado com `prefers-reduced-motion`. Sem rolagem horizontal em 360, 768, 1024 e 1440 px.
- E-mail, nome, token e conteúdo de documento não vão para log, auditoria nem mensagem de erro. A auditoria guarda só identificadores.
- Encerrar é gravar a data. Nenhuma linha é apagada.
- O pool tem cinco conexões por réplica: uma operação não pede a segunda enquanto segura a primeira. E-mail é enviado depois do commit, sem conexão presa.
- Migrações só com acréscimos, registradas em `backend/migracoes/meta/_journal.json` com `when` crescente: `0012` 1798243200000, `0013` 1798329600000, `0014` 1798416000000, `0015` 1798502400000. `test_migrar.py` confere a contagem a cada uma.
- Respostas: 401 sem sessão, 403 com tipo errado ou acesso encerrado, 503 com o banco fora do ar, 404 nas rotas novas com o login desativado. Erros trazem `{"erro": texto}`; conflitos que a tela precisa distinguir trazem também `motivo`.
- O protótipo do GitHub Pages não faz pedidos à API.

## Pontos de atenção na revisão

1. A resposta de uma gravação se perde, e a pessoa continua a digitar: a gravação seguinte não é tratada como conflito com ela mesma (tarefas 9 e 10).
2. Um colega muda a seção B enquanto a pessoa grava a A: a gravação posterior da B, com texto antigo, é recusada (tarefa 10).
3. Quem entra na equipe preenche o perfil pela primeira vez: a trilha da equipe permanece (tarefa 7).
4. Convite digitado com maiúsculas ou espaços no e-mail: vale para a mesma pessoa (tarefa 4).
5. O mentor confirma o nome no aceite e depois entra pelo Google com outro nome: o nome confirmado permanece (tarefa 4).

## Ordem e entregas

| PR | Tarefas | Tickets |
|---|---|---|
| Desenhos | 1 | #119, #120, #121 |
| 1. Papéis e convite | 2 a 6 | #122, #123, #124 |
| 2. Equipe | 7 a 12 | #125, #126, #127 |
| 3. Acompanhamento | 13 a 16 | #128, #129, #130 |

As tarefas seguem a ordem numérica. A 9 vem antes da 11, para que o convite de colegas só exista com a proteção do texto pronta.

**Verificação completa**, ao fim de cada tarefa:

```powershell
npm run lint; npm run typecheck; npm run build
npx vitest run --shard="1/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
npx vitest run --shard="2/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
```

Nas tarefas de tela, também o build do protótipo, com `GITHUB_PAGES=1`. Nas de servidor, em `backend/`: `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`, com o Postgres de testes em `127.0.0.1:55432`. Cada tarefa segue o ciclo: teste, falha, implementação, sucesso, verificação completa e commit.

---

### Tarefa 1: desenhos (#121)

**Arquivos**
- Criar, em `docs/design-system/components/`: `TelaEquipe/`, `TelaStartupsMentor/` e `TelaAdministracao/`, cada uma com `README.md` e `preview.html`
- Alterar: `AcessoMentor/`, `BarraSuperior/README.md`, `UsuariosTeste/`, `TelaMapa/`, `README.md`, `01-blueprint.md`, `02-historias-de-usuario.md`

**Decisões**
- O artefato é atualizado primeiro, e a cópia sai de `scripts/copiar-design-system.mjs`.
- `BarraSuperior` ganha a variante do CriarCE: etiqueta "CriarCE" e uma opção, "Administração". A do mentor ganha "Startups".
- `TelaEquipe`: pose `frente` e a fala "Aqui fica a sua equipe. Convide quem constrói a startup com você, para preencherem os documentos juntos."
- `AcessoMentor` mostra os estados do convite: pedir entrada, confirmar, outro e-mail e não disponível. Inclui o aceite do convite de equipe, com a lista de documentos.
- `TelaEquipe/README.md` registra também o aviso de seção alterada, com os textos da tarefa 10.
- E-mails, com o assunto "Convite para a Jornada Hard, do CriarCE":
  - Mentor: "Você recebeu um convite para atuar na mentoria da Jornada Hard, do CriarCE."
  - Equipe: "Você recebeu um convite para participar da equipe de uma startup na Jornada Hard, do CriarCE."
  - Os dois continuam com o link e "O convite vale por 7 dias e funciona uma vez, com este endereço de e-mail. Se você não esperava este convite, ignore esta mensagem."

- [ ] Criar e alterar os componentes, com pessoas e startups fictícias
- [ ] Trocar "Sem desenho" pelo nome da tela em E6, M2, C1 e C2, e retirar as três telas da lista do blueprint
- [ ] Abrir cada `preview.html` nos dois temas e em 360, 768, 1024 e 1440 px: sem rolagem horizontal, alvos de 44 px e percurso completo por teclado
- [ ] Commit `docs: desenhos de equipe, startups do mentor e administração`

### Tarefa 2: tipo de conta (#122)

**Arquivos**
- Criar: `backend/migracoes/0012_tipo_de_conta.sql`, `backend/src/criarce/login/conta.py`
- Alterar: `login/sessoes.py`, `login/dependencias.py`, `planos/rotas.py`, `jornada/rotas.py`, `ia/rotas.py`, `app.py`, tabela de endpoints do `README.md`
- Testar: `backend/tests/login/test_sessoes.py`, `test_bearer.py`, `test_rotas.py`, `backend/tests/test_rotas_planos.py`, `test_migrar.py`

**Produz**

```python
# login/sessoes.py
type Tipo = Literal["startup", "mentor", "criarce"]
@dataclass(frozen=True)
class Acesso:
    usuario_id: UUID
    sessao_hash: str
    tipo: Tipo = "startup"
    encerrado: bool = False

# login/dependencias.py
AcessoAtual    # como hoje, qualquer tipo, inclusive encerrado: só /api/conta, /api/convites e a retirada do consentimento de IA
AcessoStartup  # Annotated[Acesso | None, ...]; None só com o login desativado
AcessoMentor   # Annotated[Acesso, ...]
AcessoCriarce  # Annotated[Acesso, ...]
```

`GET /api/conta -> 200 { "tipo": Tipo, "nome": string | null, "ativo": boolean }`

**Decisões**
- `users.tipo text not null default 'startup'`, com `check`, e `users.acesso_encerrado_em timestamptz`.
- `acesso_da_sessao` lê os dois campos na mesma consulta da sessão. O token continua sem o tipo, e `_acesso_atual` compara só `usuario_id` e `sessao_hash`.
- Tipo errado: "Sua conta não tem acesso a esta área.". Encerrado, conferido antes do tipo: "Esta conta não está ativa.".

- [ ] Testes: `mentor_e_criarce_recebem_403_em_planos_jornada_e_ia`; `mudar_o_tipo_no_banco_vale_no_pedido_seguinte_com_o_mesmo_token`; `conta_encerrada_recebe_403_e_le_a_propria_conta` espera `ativo: false`; `sem_sessao_401` e `banco_fora_do_ar_503` em `/api/conta`; `login_desativado_404`; `contas_existentes_viram_startup` depois da migração
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: tipo de conta conferido a cada pedido`

### Tarefa 3: comando de administrador (#122)

**Arquivos**
- Criar: `backend/src/criarce/operacao/administrador.py`, `backend/src/criarce/login/papeis.py`, `backend/tests/operacao/test_administrador.py`
- Alterar: `banco.py`, `operacao/__main__.py`, `package.json`, `docs/operacao.md`

**Produz**

```python
# banco.py: trocam de papel dentro de uma transação já aberta
async def assumir_conta(con: Conexao, papel: Literal["app_agent_rw", "app_provisioning_rw"], account_hash: str) -> None
async def voltar_ao_app(con: Conexao) -> None  # set local role none

# login/papeis.py: na transação de quem chama
async def tem_documentos(con: Conexao, chaves: Chaves, usuario_id: UUID) -> bool  # plano ativo na conta pessoal

# operacao/administrador.py
async def definir_administrador(pool: Pool, chaves: Chaves, email: str, *, retirar: bool = False) -> Literal["definido", "retirado", "sem_mudanca", "usuario_inexistente", "tem_documentos", "outro_tipo"]
```

**Decisões**
- Uso: `npm run db:administrador -- <e-mail> [--retirar]`. `_com_papel` passa a usar `assumir_conta`.
- Definir exige `startup` sem documentos. Retirar volta a `startup` e encerra as sessões abertas. As mensagens dizem o que fazer e não repetem o e-mail.
- `usuario_inexistente`: "Nenhum usuário com esse e-mail. A pessoa precisa entrar no app uma vez antes.".

- [ ] Testes: um por resultado da assinatura; `repetir_nao_altera_nada`; `retirar_encerra_as_sessoes`; `perfil_sem_documentos_nao_impede`; `mensagem_nao_repete_o_email`
- [ ] Ver a falha, implementar, ver passar
- [ ] Documentar o primeiro administrador em `docs/operacao.md`
- [ ] Verificação completa e commit `feat: comando que define o administrador do CriarCE`

### Tarefa 4: convite de mentor na API (#123)

**Arquivos**
- Criar: `backend/migracoes/0013_convites.sql`, `backend/src/criarce/convites/` (`__init__.py`, `repositorio.py`, `aceite.py`, `rotas.py`), `backend/src/criarce/administracao/` (`__init__.py`, `rotas.py`), `backend/src/criarce/auditoria.py`, `backend/tests/test_convites.py`, `backend/tests/test_rotas_administracao.py`
- Alterar: `login/email.py`, `login/usuarios.py`, `erros.py`, `app.py`, `docker/nginx.conf`, `backend/tests/test_isolamento.py`, `README.md`

**Produz**

```
Convite = { id, email: string | null, situacao: "pendente" | "nao-enviado" | "aceito" | "vencido" | "cancelado", criadoEm, validoAte, encerradoEm: string | null }
GET  /api/administracao/convites                -> 200 { convites: Convite[], emailConfigurado: boolean }
POST /api/administracao/convites { email }      -> 201 Convite, ou 200 na repetição
POST /api/administracao/convites/{id}/reenviar  -> 200 Convite
POST /api/administracao/convites/{id}/cancelar  -> 200 Convite
POST /api/convites/consultar { token }          -> 200 { situacao: "valido", tipo, nomeSugerido } | { situacao: "indisponivel" | "outro-email" } | { situacao: "recusado", texto }
POST /api/convites/aceitar { token, nome? }     -> 200 { tipo }
```

```python
# convites/repositorio.py: na transação de quem chama
async def convidar(con: Conexao, tipo: TipoConvite, email: str, autor: UUID, equipe_id: UUID | None = None) -> tuple[Convite, str | None]  # token None: repetição, sem novo envio
async def renovar(con: Conexao, convite_id: UUID, equipe_id: UUID | None = None) -> tuple[Convite, str]
async def cancelar(con: Conexao, convite_id: UUID, equipe_id: UUID | None = None) -> Convite
async def marcar_envio(pool: Pool, convite_id: UUID, enviado: bool) -> Convite
# login/email.py
async def enviar_email(http: httpx.AsyncClient, chave: str, remetente: str, para: str, assunto: str, texto: str, html: str) -> bool
# auditoria.py
async def registrar_ato(con: Conexao, account_hash: str, acao: str, **ids: str) -> None  # assume a conta e volta ao app
# erros.py: 409 com {"erro", "motivo"}
class Conflito(Exception): motivo: str
```

**Decisões**
- Tabela `public.convites`: `id`, `email` (nulo depois da limpeza), `tipo` (`mentor` ou `equipe`), `token_hash` único, `criado_por`, `criado_em`, `expira_em`, `enviado_em`, `envios`, `janela_em`, `aceito_por`, `aceito_em`, `cancelado_em`. Índice único parcial em `(email, tipo) where aceito_em is null and cancelado_em is null`. `criarce_app` recebe `SELECT`, `INSERT` e `UPDATE`; `app_agent_rw`, nada.
- Token: `secrets.token_urlsafe(32)`, guardado com `hash_token`. Link: `{origem_do_app(app_url)}/convite#{token}`. Validade de 7 dias.
- E-mail aparado e em minúsculas, com a mesma validação `Email` do login, na criação e na comparação do aceite.
- Convidar quem já tem convite pendente ou vencido renova a mesma linha: token e validade novos. Enviado há menos de um minuto: devolve a linha como está.
- Limites por endereço, somando todas as linhas dele, sob `pg_advisory_xact_lock` do e-mail: um envio por minuto e cinco por hora. Acima deles, 429 com `Retry-After`, também em "reenviar". A devolução sem novo envio vale só para o mesmo pedido de convite, repetido dentro do minuto. Se o Resend falhar, `enviado_em` fica nulo e o reenvio é imediato, mas o envio conta no limite por hora.
- Limpeza a cada convite novo: 90 dias depois do vencimento ou do cancelamento, `email` vira nulo e `cancelado_em` recebe a data do vencimento se estiver vazio, para que a linha saia do índice.
- Sem `RESEND_API_KEY`, convidar e reenviar respondem 409 com o motivo `email_nao_configurado`.
- Situação, nesta ordem: aceito, cancelado, vencido, não enviado, pendente.
- Consultar e aceitar usam `AcessoAtual`, porque a conta encerrada pode aceitar. Token desconhecido, vencido, cancelado, substituído ou usado por outra pessoa: `indisponivel`, e 409 no aceite, com "Este convite não está mais disponível. Peça um novo a quem convidou você."
- Aceite de mentor, em uma transação com a linha do convite travada: `tem_documentos` ou tipo `criarce` recusam com "Esta conta já é usada de outra forma. Entre com outro e-mail e peça um novo convite."; senão grava `tipo = 'mentor'`, `name` e `acesso_encerrado_em = null`. `nome` é obrigatório para mentor, aparado, de 1 a 120 caracteres. Repetir pela mesma pessoa devolve 200.
- `gravar_login_google` mantém `name` quando o tipo não é `startup`.
- Auditoria na conta pessoal de quem age (`convite.criar`, `convite.reenviar`, `convite.cancelar`, `convite.aceitar`), só com o id do convite.
- Nginx: `/api/convites/(consultar|aceitar)` entra na zona `login`, com a mesma resposta 429.

- [ ] Testes de convite: uso único; vencido, cancelado e substituído com a mesma resposta; `email_com_maiusculas_e_espacos_vale_para_a_mesma_pessoa`; outro e-mail recebe `outro-email`, sem o endereço convidado no corpo; dois aceites simultâneos deixam um efeito; conta com documentos recusada; conta encerrada reativada; `login_google_depois_do_aceite_mantem_o_nome_confirmado`
- [ ] Testes de envio, com o transporte simulado de `test_rotas_email.py`: corpo do e-mail com o link e sem nome de quem convidou; falha deixa `nao-enviado`; repetição dentro de um minuto não envia; sexto envio na hora responde 429; `limpeza_apaga_o_email_e_mantem_a_linha`
- [ ] Testes de acesso: startup e mentor recebem 403 em `/api/administracao`, e sem sessão, 401; nenhum registro de log contém e-mail ou token (`caplog`)
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: convite de mentor por e-mail`

### Tarefa 5: administração, seção Mentores (#123)

**Arquivos**
- Criar: `src/features/conta/cliente-conta.ts`, `src/features/conta/GuardaConta.tsx`, `src/features/administracao/` (`tipos.ts`, `cliente-administracao.ts`, `components/TelaAdministracao.tsx`, `components/AdministracaoDaApi.tsx`), `src/components/shared/Confirmacao.tsx`, `src/app/administracao/layout.tsx`, `src/app/administracao/page.tsx`, com testes em `src/features/conta/__tests__/` e `src/features/administracao/__tests__/`
- Alterar: `src/components/layout/BarraJornada.tsx`, `src/app/jornada/layout.tsx`, `src/app/(dashboard)/layout.tsx`, `src/proxy.ts`, `src/__tests__/proxy.test.ts`

**Produz**

```ts
// cliente-conta.ts
export type TipoConta = "startup" | "mentor" | "criarce"
export type Conta = { tipo: TipoConta; nome: string | null; ativo: boolean }
export const DESTINOS: Record<TipoConta, string> // /jornada, /mentor, /administracao
export const lerConta: () => Promise<Conta>
export const irParaDestino: () => Promise<void> // página inteira; se a leitura falhar, /jornada

// GuardaConta.tsx
export function GuardaConta({ tipo, children }: { tipo: TipoConta; children: ReactNode }): ReactNode

// TelaAdministracao.tsx
type Props = { dados: DadosAdministracao; acoes: AcoesAdministracao }
export type DadosAdministracao = { convites: Convite[]; emailConfigurado: boolean }
export type AcoesAdministracao = { convidar(email: string): Promise<void>; reenviar(id: string): Promise<void>; cancelar(id: string): Promise<void> }
```

**Decisões**
- `GuardaConta` com tipo `startup` mostra as telas de imediato e só redireciona quando a conta lida é de outro tipo: quem usa o app hoje não espera um pedido a mais, e o login desativado (404) continua a funcionar. Nos outros tipos, espera a leitura, com "Carregando", e em falha mostra a explicação e "Tentar novamente". Conta inativa vê "Esta conta não está ativa." e "Sair".
- `Confirmacao` usa o `Dialog` do Base UI: título, efeito, botão da ação e "Voltar". O foco volta ao botão de origem.
- `BarraJornada` ganha a variante `criarce`.
- Falha de rede mantém o e-mail digitado e mostra o erro junto do campo. A validação é a mesma de `Email`.
- `proxy.ts` passa a cobrir `/administracao`, com destino `/entrar`.
- No protótipo, até a tarefa 15, a página mostra "Esta tela faz parte do app com servidor."

- [ ] Testes: a guarda leva mentor de `/jornada` a `/mentor` e startup de `/administracao` a `/jornada`; `startup_ve_a_tela_antes_da_resposta_da_conta`; falha não vira lista vazia; convidar, reenviar e cancelar com confirmação; e-mail mantido depois da falha; cada situação aparece em texto; aviso sem e-mail configurado; proxy sem sessão
- [ ] Ver a falha, implementar, ver passar
- [ ] Conferir por teclado, nos dois temas e nas quatro larguras
- [ ] Verificação completa e commit `feat: administração do CriarCE com convite de mentores`

### Tarefa 6: entrada do mentor e aceite (#124)

**Arquivos**
- Criar: `src/app/entrar/mentor/page.tsx`, `src/app/convite/page.tsx`, `src/features/convite/` (`cliente-convite.ts`, `components/TelaConvite.tsx`, `__tests__/convite.test.tsx`), `src/features/mentor/components/AvaliacoesDoMentor.tsx`
- Renomear: `src/app/mentor/page.demo.tsx` e `layout.demo.tsx` para `page.tsx` e `layout.tsx`, que escolhem por `modoDemo`. `/mentor/[documento]` segue só no protótipo
- Alterar: `TelaEntrada.tsx`, `EntrarComEmail.tsx`, `EntrarComGoogle.tsx`, `src/proxy.ts`, `backend/src/criarce/login/cookies.py`, `login/rotas.py`, com os testes de cada um

**Produz**

```python
class DadosOAuth(NamedTuple):
    state: str
    verifier: str
    destino: str = ""  # "", "mentor" ou "convite"; cookie anterior, sem o campo, vale ""
```

```ts
type Destino = "mentor" | "convite"
EntrarComGoogle({ erro, destino }: { erro?: string; destino?: Destino })
EntrarComEmail({ destino }: { destino?: Destino })
TelaEntrada({ ..., perfil }: { perfil?: "startup" | "mentor" })
```

**Decisões**
- `/auth/google?destino=` aceita só os dois valores; outro é ignorado. Sucesso: `convite` volta a `/convite`, e os demais seguem o tipo gravado. Erro: `/entrar`, `/entrar/mentor` ou `/convite`, com `?erro=`.
- Na entrada por e-mail, `convite` recarrega `/convite`, e os demais chamam `irParaDestino`.
- `/convite` lê o token depois de `#`, guarda em `sessionStorage` (`criarce:convite`), retira do endereço com `history.replaceState` e só então consulta. O token sai da sessão depois do aceite.
- Estados: sem token ("Abra o convite pelo link do e-mail."), sem sessão, válido, outro e-mail, recusado, indisponível e falha com "Tentar novamente". "Sair e entrar com outro e-mail" encerra a sessão e mantém o token.
- `/entrar/mentor`: título "Acesso do mentor", texto "Para mentores convidados pelo CriarCE." e link "Sou de uma startup". `/entrar` ganha "Sou mentor". No protótipo, `/entrar/mentor` mostra os usuários de teste, sem os links.
- `proxy.ts` cobre `/mentor`, com destino `/entrar/mentor`.

- [ ] Testes do servidor: destino por tipo; `destino=convite` volta a `/convite`; valor fora da lista ignorado; cookie sem o campo aceito; erro volta à tela de origem
- [ ] Testes da tela: um por estado; token fora do endereço depois da leitura; falha de rede e nova tentativa sem reabrir o e-mail; conta de startup que entra por `/entrar/mentor` vai a `/jornada`; Helena continua a chegar a "Avaliações" no protótipo
- [ ] Ver a falha, implementar, ver passar
- [ ] Percorrer no navegador, com contas fictícias, por e-mail: administrador, convite, aceite, "Avaliações"
- [ ] Verificação completa e commit `feat: entrada do mentor e aceite do convite`

### Tarefa 7: a conta usada em cada pedido (#125)

**Arquivos**
- Criar: `backend/migracoes/0014_equipes.sql`, `backend/src/criarce/equipes/__init__.py`, `backend/src/criarce/equipes/nome.py`
- Alterar: `seguranca/conta.py`, `idempotencia.py`, `planos/repositorio.py`, `jornada/schema.py`, `jornada/repositorio.py`, `jornada/rotas.py`, `erros.py`, `app.py`, `login/papeis.py`, `src/features/jornada/tipos.ts`, `cliente-jornada.ts`, `TelaBoasVindas.tsx`, `scripts/smoke-stack.sh`
- Testar: `backend/tests/test_conta.py`, `test_isolamento.py`, `test_repositorio.py`, `test_rotas_jornada.py`, `src/features/jornada/__tests__/`

**Produz**

```python
# seguranca/conta.py
@dataclass(frozen=True)
class Conta:
    ...                              # campos atuais
    usuario_id: UUID | None = None
    equipe_id: UUID | None = None

async def abrir_conta(pool, chaves, acesso) -> Conta          # a da equipe ativa, ou a da pessoa
async def abrir_conta_pessoal(pool, chaves, acesso) -> Conta
async def abrir_conta_da_equipe(pool, chaves, equipe_id: UUID, acesso) -> Conta  # sujeito "equipe:{id}"
async def travar_participacao(con: Conexao, conta: Conta) -> None  # compartilhada; lança ContaMudou
async def travar_pessoas(con: Conexao, ids: Iterable[UUID]) -> None  # exclusiva, em ordem de id
class ContaMudou(Exception): entrou: bool

# equipes/nome.py
def selar_nome(chaves: Chaves, equipe_id: UUID, nome: str) -> bytes
def abrir_nome(chaves: Chaves, equipe_id: UUID, envelope: bytes) -> str
```

`GET /api/jornada` ganha `equipe: { startup, cidade, trilha } | null`.

**Decisões**
- `equipes`: `id`, `nome_envelope bytea`, `criada_em`, `encerrada_em`. O nome usa `chaves.cifra` e o contexto `equipe|{id}|nome`.
- `equipe_pessoas`: `id`, `equipe_id`, `usuario_id`, `papel`, `perfil_envelope bytea` (nome e função, chave da equipe, contexto `{account_hash}|pessoa|{usuario_id}`), `entrada_em`, `saida_em`. Índices únicos parciais com `saida_em is null`: por `usuario_id`, e por `equipe_id` quando `papel = 'representante'`.
- `equipe_passagens`: `participacao_id`, `origem_entity_id`, `destino_entity_id` (único). Liga cada documento trazido à sua cópia, porque `entity_id` é único no banco inteiro e o id do plano pode mudar na chegada.
- `convites` ganha `equipe_id`, com `check ((tipo = 'equipe') = (equipe_id is not null))`, e o índice de pendentes passa a `(email, tipo, equipe_id) nulls not distinct`.
- `criarce_app` lê, insere e altera as tabelas novas. `app_agent_rw` lê só `equipe_pessoas (id, usuario_id, equipe_id, saida_em)` e `equipe_passagens`.
- `travar_participacao` usa `pg_advisory_xact_lock_shared(hashtextextended('participacao:' || usuario_id, 0))` e relê a equipe. É a primeira instrução de `idempotencia.executar` e da gravação da jornada pessoal. A jornada da equipe trava antes a linha de `equipes`. Sem `usuario_id`, não faz nada.
- `ContaMudou` com `entrou`: o repositório reabre a conta e refaz o pedido, no máximo três vezes. Por saída, ou de uma equipe para outra: `Conflito("fora_da_equipe")`, com "Você não participa mais desta equipe. O texto não foi gravado."
- Ordem das travas: linha de `equipes`, linha de `convites`, pessoas em ordem de id, linha de `users`. É a mesma nas tarefas 8, 11 e 13. O `equipe_id` de um convite não muda, então é lido sem trava para travar a equipe primeiro.
- Gravação da jornada refeita porque a pessoa entrou em uma equipe: para integrante, grava só o perfil, e startup, cidade e trilha da equipe permanecem. Para representante, que acabou de criar a equipe, grava tudo.
- Jornada: a conta pessoal guarda o formato atual. A da equipe guarda, em `entities.jornadas`, só `{cidade, trilha}`; a startup vem de `equipes`. Na leitura, startup, cidade e trilha da equipe prevalecem. Na gravação, em uma transação, os três vão à equipe, e a linha pessoal mantém os próprios, se já existirem. O perfil atualiza `perfil_envelope`.
- `trilha: null` nunca apaga a trilha da equipe. No cliente, `gravarJornada` parte da trilha da equipe.
- Boas-vindas de quem chega: startup e cidade já preenchidas por `equipe`.
- `tem_documentos` passa a responder verdadeiro também com participação ativa.

- [ ] Testes de conta: com e sem equipe, depois da saída e com o login desativado; o sujeito da equipe não coincide com o de uma pessoa
- [ ] Testes de gravação: `entrada_durante_o_pedido_grava_na_equipe`, com a participação criada entre `abrir_conta` e `executar`; `saida_durante_o_pedido_recusa_e_nao_grava_na_conta_pessoal`; a gravação espera a trava exclusiva de outra conexão
- [ ] Testes de isolamento: duas equipes, e equipe e pessoa, não se leem nem com consulta direta; privilégios das tabelas novas; nome da startup ilegível no banco
- [ ] Testes de jornada: duas pessoas leem a mesma startup, cidade e trilha, com nome e papel próprios; `primeiro_perfil_na_equipe_mantem_a_trilha`; formato de quem não tem equipe igual ao atual, com `equipe: null`
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: conta da equipe resolvida em um só ponto`

### Tarefa 8: passagem para a equipe e volta (#125)

**Arquivos**
- Criar: `backend/src/criarce/equipes/` (`passagem.py`, `repositorio.py`, `rotas.py`), `backend/src/criarce/operacao/desfazer_equipe.py`, `backend/tests/test_passagem.py`, `backend/tests/test_rotas_equipe.py`, `backend/tests/operacao/test_desfazer_equipe.py`
- Alterar: `planos/repositorio.py`, `planos/schema.py`, `operacao/copiar.py`, `operacao/__main__.py`, `app.py`, `package.json`, `docs/operacao.md`, `README.md`

**Produz**

```
GET  /api/equipe -> 200 { equipe: Equipe | null, documentos: { id, nome }[] }
POST /api/equipe -> 201 Equipe, ou 200 se já existir; 409 "sem_perfil"
Equipe  = { id, startup, situacao: "em-formacao" | "formada", representante: boolean, pessoas: Pessoa[], convites: Convite[] | null, emailConfigurado: boolean }
Pessoa  = { id, nome: string | null, email: string | null, funcao: string | null, papel: "representante" | "integrante", voce: boolean }
```

```python
# equipes/passagem.py: na transação e com as travas de quem chama
async def levar_documentos(con: Conexao, chaves: Chaves, pessoal: Conta, equipe: Conta, participacao_id: UUID) -> int
async def devolver_originais(con: Conexao, pessoal: Conta, participacao_id: UUID) -> int
# equipes/repositorio.py
async def criar_equipe(pool: Pool, chaves: Chaves, acesso: Acesso) -> tuple[Equipe, bool]
async def desfazer_equipe(pool: Pool, chaves: Chaves, equipe_id: UUID) -> int  # documentos sem dono presente, entregues à representante
```

**Decisões**
- `criar_equipe` sorteia o id e abre as duas contas antes da transação. Uma conta de equipe sem uso, deixada por uma falha, é inofensiva.
- Cada documento: abrir o original, inserir a cópia com `entity_id` novo e `current_version` e `version` iguais aos do original, reabrir a cópia, comparar com `serializar` e marcar o original como `archived`. Diferença lança erro e desfaz tudo. A linha em `equipe_passagens` entra na mesma transação.
- Se a equipe já tem plano ativo com o mesmo id, a cópia recebe um id de plano novo.
- A equipe nasce com startup, cidade, trilha e perfil da jornada pessoal. Sem perfil: `Conflito("sem_perfil")`.
- `devolver_originais` muda para `active` os originais daquela participação.
- `desfazer_equipe` abre as contas pessoais, trava equipe, convites pendentes e pessoas e, se os participantes mudaram, recomeça. Cada original volta a `active` e recebe, com `gravar_plano`, o conteúdo atual da cópia, com o id do original. Os demais documentos da equipe vão para a representante. O que veio de outra pessoa, pela passagem ou pela conversão, recebe sempre id novo, para não ser tomado por um plano antigo dela. Os outros mantêm o id, salvo se ela já o tiver. Startup, cidade e trilha atuais também vão para a jornada pessoal da representante. Participações, convites pendentes e equipe recebem a data de encerramento.
- Comando: `npm run db:desfazer-equipe -- <e-mail de qualquer participante>`. A saída informa quantos documentos ficaram com a representante.
- Pedido repetido com a chave usada na conta pessoal devolve o documento da equipe: o id do original é traduzido por `equipe_passagens` quando a cópia recebeu id novo.
- `migrar`, `importar` e `vincular` recusam dono que não seja startup, com explicação, sem interromper a conversão dos demais.
- `criar` de plano deriva o id com `uuid5` de `{usuario_id}|{chave}` quando há sessão, e devolve o plano existente se ele já estiver na conta, sem gravar.
- `copiar` trata original `archived` como `destino_removido`, para `migrar` e `importar` não o recriarem.
- `pessoas[].email` só vem quando `nome` é nulo. `convites` é nulo para integrante e, até a tarefa 11, lista vazia para a representante.

- [ ] Testes de passagem: conteúdo e número de versão iguais; nenhum documento em dobro na lista; `falha_no_segundo_documento_nao_deixa_efeito`, com erro injetado; repetir o `POST` devolve a mesma equipe; pedidos simultâneos criam uma só
- [ ] Testes de volta: saída devolve o estado do dia da entrada; quem sai, edita e volta traz um documento novo e mantém o da equipe; desfazer devolve o texto escrito depois da passagem; documento de quem já saiu vai para a representante e não muda na conta de quem saiu
- [ ] Testes de operação: `criacao_reenviada_depois_da_passagem_devolve_o_mesmo_plano`; `migrar` e `importar` repetidos não recriam; plano antigo não convertido vai para a equipe; o comando não repete o e-mail
- [ ] Ver a falha, implementar, ver passar
- [ ] Escrever o roteiro em `docs/operacao.md`: backup do banco e das chaves, atualização, passagem e volta
- [ ] Verificação completa e commit `feat: passagem dos documentos para a equipe, com volta`

### Tarefa 9: edição simultânea no servidor (#126)

**Arquivos**
- Alterar: `planos/rotas.py`, `planos/repositorio.py`, `ia/rotas.py`
- Testar: `backend/tests/test_rotas_planos.py`, `test_repositorio.py`, `backend/tests/ia/test_rotas.py`

**Produz**

| Cabeçalho | Onde | Valor |
|---|---|---|
| `Plano-Versao` | Resposta de `GET`, `POST` e `PATCH` de um plano | `{entity_id}.{versao}` |
| `Plano-Base` | `PATCH` de seção | A `Plano-Versao` em que o texto daquela seção se baseou |
| `Plano-Pendentes` | `PATCH` de seção, opcional | Até 20 chaves de idempotência, separadas por vírgula, das gravações dessa seção ainda sem resposta |

`RepositorioPlanos.obter`, `criar` e `salvar_secao` passam a devolver `PlanoLido`. `salvar_secao` recebe `base: Base | None`.

**Decisões**
- Com a linha travada, nesta ordem:
  1. Sem `Plano-Base`: grava, exceto quando a pessoa já saiu de uma equipe, tenha ou não outra ativa, caso em que recebe `fora_da_equipe`. Comentário no código: `shortcut: aceita aba aberta antes da entrega 2, exigir a base na entrega 3`.
  2. Base de outro documento, que não o atual nem o original dele (item 4): `Conflito("outro_documento")`, mesmo com texto igual. Nos demais casos, seção atual igual à recebida: grava.
  3. A versão de referência é a maior entre a base e as versões gravadas pelas chaves pendentes que tiveram sucesso neste documento, lidas de `idempotency.keys`.
  4. A base vale se o `entity_id` é o do documento atual, ou o original dele em `equipe_passagens` de uma participação ativa da própria pessoa.
  5. Seção atual igual à da versão de referência: grava. Diferente, ou versão inexistente: `Conflito("secao_alterada")`.
- Quem não tem equipe ativa, já teve uma e envia base de outro documento, ou de um plano que não existe na conta, recebe `fora_da_equipe`.
- `entity_id` na base impede que o mesmo número de versão, em duas contas, passe por igual.
- A base e as pendentes ficam fora do `conteudo` do `Pedido`: reenviar a mesma chave com base mais nova não pode virar "outro conteúdo".
- Resposta: `{"erro": "Esta seção mudou depois que você a abriu. O seu texto não foi gravado.", "motivo": "secao_alterada"}`, sem `Retry-After`. Cabeçalho malformado: 400.

- [ ] Testes: seções diferentes gravam a partir da mesma base; mesma seção, a segunda recebe 409 sem conteúdo no corpo; reenvio com a mesma chave repete o resultado, também com base mais nova; versão inexistente é conflito; sem base, grava; mesmo texto dos dois lados, grava
- [ ] Testes de borda: `gravacao_sem_resposta_seguida_de_outra_nao_e_conflito`, com a primeira em `Plano-Pendentes`; `aba_aberta_antes_da_passagem_continua_a_gravar`; `mesma_versao_de_outra_conta_nao_e_aceita`; `aba_de_quem_saiu_recebe_fora_da_equipe`, com o plano presente e ausente na conta pessoal; a mesma chave usada na equipe e repetida depois da saída não muda o plano pessoal; quem sai, edita e volta não grava, pela aba antiga, na cópia anterior da equipe
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: gravação de seção confere a versão de base`

### Tarefa 10: edição simultânea na tela (#126)

**Arquivos**
- Criar: `src/features/plano/components/AvisoConflito.tsx`
- Alterar: `src/features/plano/cliente-planos.ts`, `hooks.ts`, `components/PlanoCarregado.tsx`, `src/stores/usePlanStore.ts`, `src/components/shared/SaveStatus.tsx`
- Testar: `src/features/plano/__tests__/autosave.test.tsx`, `cliente-http.test.ts`, `src/stores/__tests__/`

**Produz**

```ts
// cliente-planos.ts
export type PlanoAberto = BusinessPlan & { versao?: string } // de Plano-Versao; ausente no protótipo
export class ConflitoError extends Error { motivo: "secao_alterada" | "outro_documento" | "fora_da_equipe" }
salvarSecao(id, secao, dados, opcoes?: { keepalive?: boolean; base?: string }): Promise<PlanoAberto>

// usePlanStore.ts
bases: Partial<Record<ChaveSalvavel, string>>
conflitos: Partial<Record<ChaveSalvavel, { motivo: ConflitoError["motivo"]; meu?: unknown }>>
revisao: number // key do conteúdo: muda quando o texto da tela precisa ser refeito a partir da store
```

**Decisões**
- **A base é por seção.** Abrir o plano define todas; gravar uma seção atualiza só a dela. Uma base única faria a gravação da seção A validar um texto antigo da B.
- `cliente-planos.ts` guarda, por seção, as chaves enviadas sem resposta confirmada e as manda em `Plano-Pendentes`, que é omitido com a lista vazia. Uma confirmação ou uma releitura do plano esvazia a lista.
- Dado relido do servidor só entra na store quando alguma seção difere, nada está pendente nem inválido e nenhum campo está em foco. Aí `hidratar` refaz bases e soma 1 em `revisao`. Fora disso, espera a próxima leitura.
- Seção em conflito continua em `dirty`, para o aviso do navegador ao fechar, e sai da gravação automática e de `descarregar`. `salvarPendentes` falha com conflito aberto, como já faz com rascunho inválido.
- Aviso, com `role="alert"`, no topo da tela do plano:

| Estado | Texto | Ações |
|---|---|---|
| Seção alterada | "Esta seção mudou em outra janela ou por um colega. O seu texto está na tela e ainda não foi salvo." | "Ver o texto do colega", "Manter o meu" |
| Vendo o outro texto | "Este é o texto salvo. O seu continua guardado nesta aba." | "Usar este texto", "Voltar ao meu" |
| Outro documento | "Este plano mudou de lugar. O texto não foi gravado. Copie o que precisar antes de sair desta tela." | "Ver meus documentos" |
| Fora da equipe | "Você não participa mais desta equipe. O texto não foi gravado. Copie o que precisar antes de sair desta tela." | "Ver meus documentos" |

- "Ver o texto do colega" relê o plano, guarda o texto da pessoa em `meu` e mostra o do servidor. "Manter o meu" relê só para obter a base nova e grava. Nos dois casos, se a releitura responde 404 ou traz outro documento (a parte da `Plano-Versao` antes do ponto difere da base da seção), a tela reenvia o texto com a base que já tinha e segue a resposta: `fora_da_equipe` e `outro_documento` levam ao aviso correspondente, sem trocar nem gravar nada, e `secao_alterada` mostra que o documento é o mesmo, agora na equipe, e a escolha continua com a versão lida. Se a releitura falhar, o conflito e o texto permanecem, com a explicação. Texto não salvo, aberto ou deixado em outro plano, pede confirmação ao fechar a aba em qualquer tela e aparece em "Meus documentos". Enquanto o texto salvo aparece, os campos ficam só para leitura, no estado próprio do Campo.
- `SaveStatus` ganha o estado `conflito`: "Não salvo, escolha o texto".

- [ ] Testes: as duas escolhas e a volta ao próprio texto; falha de rede na releitura mantém o texto; `colega_muda_b_enquanto_gravo_a_e_minha_b_antiga_e_enviada_com_a_base_antiga`; `resposta_perdida_e_nova_edicao_enviam_a_chave_pendente`; plano relido sem foco atualiza a tela, e com foco não a muda; fechar a aba com conflito pede confirmação; aba de quem saiu mostra o aviso; protótipo sem cabeçalhos continua a gravar
- [ ] Ver a falha, implementar, ver passar
- [ ] Conferir com duas janelas e duas contas fictícias, por teclado e com o aviso anunciado
- [ ] Verificação completa e commit `feat: escolha do texto quando um colega muda a mesma seção`

### Tarefa 11: colegas na API (#127)

**Arquivos**
- Alterar: `equipes/repositorio.py`, `equipes/rotas.py`, `convites/repositorio.py`, `convites/aceite.py`, `convites/rotas.py`, `README.md`
- Testar: `backend/tests/test_rotas_equipe.py`, `test_convites.py`

**Produz**

```
POST /api/equipe/convites { email }            -> 201 Convite, ou 200 na repetição
POST /api/equipe/convites/{id}/reenviar        -> 200 Convite
POST /api/equipe/convites/{id}/cancelar        -> 200 Convite
POST /api/equipe/pessoas/{id}/encerrar         -> 200 Equipe
POST /api/equipe/pessoas/{id}/representar      -> 200 Equipe
POST /api/equipe/sair { equipe }               -> 204
POST /api/equipe/desfazer { equipe }           -> 204
consultar, tipo equipe -> { situacao: "valido", tipo: "equipe", startup, documentos: { id, nome }[] }
```

**Decisões**
- Ação de representante pedida por integrante, e id de outra equipe: 403 "Só a pessoa representante pode fazer isso.".
- Dez convites pendentes e dentro da validade por equipe; o seguinte recebe 409 `limite_de_convites`. E-mail de quem já está na equipe: 409 `ja_participa`. Nenhuma resposta revela conta ou outra equipe.
- Aceite, em uma transação: equipe, convite e pessoa travados; confere tipo `startup`, equipe aberta e nenhuma participação ativa; cria a participação, chama `levar_documentos` e grava `perfil_envelope` se houver perfil. A linha de jornada da equipe não muda.
- Recusas em `consultar` e no aceite: "Você já participa de uma equipe. Saia dela para aceitar este convite." e, para mentor ou CriarCE, o texto da tarefa 4.
- Passar a representação faz duas alterações na mesma transação: primeiro a atual vira `integrante`.
- `sair` e `encerrar` gravam `saida_em` e chamam `devolver_originais`. Representante com colegas em `sair`: 409 `passe_a_representacao`. Representante sem colegas em `sair`: 409 `desfaca_a_equipe`. `desfazer` com colegas: 409 `equipe_com_colegas`. Encerrar a própria participação recebe as mesmas recusas de `sair`, e representar quem já saiu recebe 409 `pessoa_saiu`. Reenviar um convite vencido com dez pendentes: 409 `limite_de_convites`.
- Repetir `encerrar`, `representar` e `cancelar` devolve o mesmo estado. Repetir `sair` ou `desfazer` responde 204. Os dois levam o id da equipe da tela, obrigatório: se não for a equipe atual da pessoa, 204 sem mudança, para que uma aba antiga não encerre outra equipe.
- Até vinte envios de convite por hora e por equipe, contados com a equipe travada e somados aos convites que a representante atual criou em outras equipes, para que desfazer e recriar não zere a conta. O seguinte recebe 429, sem revelar endereço.
- Auditoria na conta da equipe: `equipe.criar`, `equipe.entrar`, `equipe.sair`, `equipe.encerrar`, `equipe.representar`, `equipe.desfazer`.

- [ ] Testes: percurso de duas pessoas até "formada"; documentos do colega chegam à equipe; permissões com pedido direto; sessão aberta perde o acesso no pedido seguinte; saída e transferência; décimo primeiro convite; aceite repetido e simultâneo; aceite simultâneo a `desfazer` termina em um dos dois estados completos; startup só aparece em `consultar` com o e-mail certo; e-mail sem o nome da startup
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: convite, saída e representação na equipe`

### Tarefa 12: telas da equipe (#127)

**Arquivos**
- Criar: `src/app/equipe/layout.tsx`, `src/app/equipe/page.tsx`, `src/features/equipe/` (`tipos.ts`, `cliente-equipe.ts`, `components/TelaEquipe.tsx`, `components/EquipeDaApi.tsx`, `__tests__/equipe.test.tsx`)
- Alterar: `src/features/jornada/components/TelaMapa.tsx`, `src/features/convite/components/TelaConvite.tsx`, `src/proxy.ts`, com os testes de cada um

**Produz**

```ts
type Props = { dados: LeituraEquipe; acoes: AcoesEquipe }
export type LeituraEquipe = { equipe: Equipe | null; documentos: { id: string; nome: string }[]; temPerfil: boolean }
export type AcoesEquipe = {
  criar(): Promise<void>; convidar(email: string): Promise<void>; reenviar(id: string): Promise<void>; cancelar(id: string): Promise<void>
  encerrar(id: string): Promise<void>; representar(id: string): Promise<void>; sair(): Promise<void>; desfazer(): Promise<void>
}
```

**Decisões**
- `temPerfil` vem da leitura de `/api/jornada`. Sem ele, a tela leva às boas-vindas.
- Criar, aceitar, sair e desfazer trocam a conta usada: antes, `salvarPendentes`; depois, navegação de página inteira, para que a store e o cache não guardem os documentos da conta anterior.
- Com alteração que não pode ser salva, a ação não segue e a tela explica.
- Confirmações dizem o efeito: "Sair da equipe" informa que os documentos ficam com a equipe e que a pessoa volta aos que trouxe, como estavam no dia da entrada; "Encerrar" diz o mesmo sobre o colega; "Desfazer equipe" informa que os documentos voltam no estado mais recente.
- `TelaMapa` ganha o link "Equipe". `proxy.ts` cobre `/equipe`.
- No protótipo, até a tarefa 15, a página mostra "Esta tela faz parte do app com servidor.", e o mapa não mostra o link.

- [ ] Testes: criação com a lista de documentos antes de confirmar; "Equipe em formação" e "Equipe formada"; integrante não vê convites nem ações; cada confirmação; falha de rede mantém a tela e o e-mail; `alteracao_pendente_e_salva_antes_de_trocar_de_conta`; aceite de equipe com startup e documentos; proxy sem sessão
- [ ] Ver a falha, implementar, ver passar
- [ ] Percorrer no navegador com duas contas fictícias, por teclado, nos dois temas e nas quatro larguras
- [ ] Verificação completa e commit `feat: tela da equipe e aceite de colegas`

### Tarefa 13: vínculos e encerramento de acesso (#128)

**Arquivos**
- Criar: `backend/migracoes/0015_vinculos.sql`, `backend/src/criarce/vinculos.py`
- Alterar: `administracao/rotas.py`, `equipes/repositorio.py`, `src/features/administracao/`, `docs/operacao.md`, `README.md`
- Testar: `backend/tests/test_rotas_administracao.py`, `test_isolamento.py`, `src/features/administracao/__tests__/`

**Produz**

```
GET  /api/administracao/mentores               -> 200 { mentores: { id, nome, email, ativo, startups: number }[] }
POST /api/administracao/mentores/{id}/encerrar -> 204
GET  /api/administracao/startups               -> 200 { startups: { id, nome, pessoas: number, mentor: { id, nome } | null, vinculoId: string | null }[] }
POST /api/administracao/vinculos { mentorId, equipeId } -> 201 { id }, ou 200 na repetição
POST /api/administracao/vinculos/{id}/encerrar -> 204
```

```python
# vinculos.py: toda rota do mentor consulta esta função a cada pedido
async def ha_vinculo(con: Conexao, mentor_id: UUID, equipe_id: UUID) -> bool
```

**Decisões**
- `vinculos`: `id`, `mentor_id`, `equipe_id`, `criado_por`, `criado_em`, `encerrado_por`, `encerrado_em`. Um índice único parcial em `equipe_id where encerrado_em is null` basta para um mentor por startup e para não repetir o par.
- Criar exige mentor ativo e equipe aberta. Outro mentor ativo: 409 `ja_tem_mentor`, "Esta startup já tem mentor. Encerre o vínculo atual antes de criar outro."
- Encerrar acesso, em uma transação: `acesso_encerrado_em`, vínculos, convites de mentor pendentes do mesmo e-mail e sessões abertas. Repetir responde 204. Id que não é de mentor: 404.
- `desfazer_equipe` passa a encerrar o vínculo ativo.
- Auditoria na conta pessoal do administrador: `vinculo.criar`, `vinculo.encerrar`, `mentor.encerrar`.
- `DadosAdministracao` ganha `mentores` e `startups`; `AcoesAdministracao` ganha `vincular(mentorId, equipeId)`, `encerrarVinculo(id)` e `encerrarAcesso(id)`. "Encerrar acesso" confirma com "As sessões e os vínculos terminam agora. Os registros permanecem."
- Sem startups: "Uma startup aparece aqui depois de criar a equipe."

- [ ] Testes: criar, repetir e dois pedidos simultâneos deixam um vínculo ativo; segundo mentor recusado; encerramento vale no pedido seguinte; falha no meio do encerramento de acesso não deixa efeito; conta encerrada entra e só lê `/api/conta`; novo convite reativa sem recriar vínculos; nenhuma linha apagada; acesso negado por tipo
- [ ] Testes da tela: vincular, encerrar com confirmação por teclado, escolha mantida depois de falha
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: vínculo entre mentor e startup`

### Tarefa 14: startups do mentor (#129)

**Arquivos**
- Criar: `backend/src/criarce/mentor/` (`__init__.py`, `rotas.py`), `backend/tests/test_rotas_mentor.py`, `src/app/mentor/startups/page.tsx`, `src/features/mentor/` (`cliente-mentor.ts`, `components/TelaStartupsMentor.tsx`, `components/StartupsDaApi.tsx`, `__tests__/startups.test.tsx`)
- Alterar: `app.py`, `src/components/layout/BarraJornada.tsx`, `README.md`

**Produz**

```
GET /api/mentor/startups      -> 200 { startups: StartupDoMentor[] }
GET /api/mentor/startups/{id} -> 200 StartupDoMentor
StartupDoMentor = { id, nome, documentos: [{ tipo: "plano", situacao: "nao-iniciado" | "em-preenchimento" }] }
```

**Decisões**
- A situação vem de `select exists` de plano ativo, na conta de hash `account_hash(chaves, f"equipe:{id}")`. A rota não chama `abrir_conta_da_equipe` nem usa a chave dos documentos.
- Startup inexistente, sem vínculo ou id malformado: 403 "Sua conta não tem acesso a esta startup.".
- O cartão mostra a situação em `Etiqueta` e "O conteúdo aparece aqui quando a startup enviar o documento.", sem botão de abrir. Sem vínculos: "Os vínculos são criados pela equipe do CriarCE."
- No protótipo, a página usa `TelaStartupsMentor` com as startups lidas da store. A tarefa 15 passa a mostrar só as vinculadas.

- [ ] Testes: só as vinculadas; vínculo encerrado com sessão aberta; as três recusas com corpo idêntico; `resposta_nao_traz_conteudo_titulo_nem_nome_do_plano`; acesso negado por tipo; lista vazia e falha de rede distintas na tela; a barra da mentora no protótipo leva a uma tela existente
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: startups acompanhadas pelo mentor`

### Tarefa 15: protótipo (#130)

**Arquivos**
- Criar: `src/features/prototipo/components/EquipeDoPrototipo.tsx`, `AdministracaoDoPrototipo.tsx`
- Alterar: `src/features/prototipo/tipos.ts`, `dados-iniciais.ts`, `store.ts`, `components/UsuariosTeste.tsx`, `components/GuardaPrototipo.tsx`, `src/app/equipe/`, `src/app/administracao/`, `TelaMapa.tsx`
- Testar: `src/features/prototipo/__tests__/`

**Decisões**
- Rafael Nunes: id `rafael`, papel `criarce`, "Equipe do CriarCE", texto "Convida mentores e define quem acompanha cada startup.", etiqueta "Administração". Entra em `/administracao`.
- Caio tem equipe formada com Bruna Reis, fictícia, e vínculo com Helena. Marina começa sem equipe.
- `TelaEquipe` e `TelaAdministracao` são as mesmas do app, com dados e ações da store. Convidar mostra o aviso de exemplo já adotado e não envia nada.
- Os campos novos da store têm valor padrão no schema: um registro anterior continua a abrir, com os documentos preservados. "Recomeçar" restaura tudo.

- [ ] Testes: quatro usuários na entrada; percurso de Rafael; vínculo encerrado por Rafael some para Helena; `registro_da_versao_anterior_abre_com_os_documentos`; "Recomeçar"; planos da demonstração antiga intactos; nenhum `fetch`
- [ ] Ver a falha, implementar, ver passar
- [ ] Conferir o build com `GITHUB_PAGES=1` na subpasta, nos dois temas e nas quatro larguras
- [ ] Verificação completa e commit `feat: equipe e administração no protótipo`

### Tarefa 16: validação e documentação (#130)

**Arquivos**
- Criar: `docs/fases/fase-11-equipes-e-mentores.md`
- Alterar: `scripts/smoke-stack.sh`, `README.md`, `docs/operacao.md`, `docs/fases/README.md`, `docs/design-system/README.md`, `docs/design-system/01-blueprint.md`

**Decisões**
- O ensaio roda em um projeto compose descartável, `criarce-teste`, nunca no `criarce`.
- O smoke cobre: 403 por tipo, equipe com duas contas fictícias, documento comum, conflito de seção e, na limpeza, a conta da equipe.

- [ ] Ampliar o smoke e rodá-lo na stack descartável: termina com `OK`
- [ ] Ensaiar, em um banco com planos e jornadas da versão anterior: backup, atualização, passagem, interrupção no meio, repetição e volta. Comparar os documentos antes e depois
- [ ] Percorrer com contas fictícias: administrador, convite, aceite, equipe de duas pessoas, vínculo, consulta do mentor, fim do vínculo e fim do acesso. Repetir os encerramentos com as telas abertas em outra janela
- [ ] Buscar nos registros da API e do Nginx os e-mails, nomes, tokens e textos usados no percurso: nenhuma ocorrência
- [ ] Conferir teclado, leitor de tela, movimento reduzido, os dois temas e as quatro larguras. O que não for conferido fica escrito na página da fase
- [ ] Preencher a tabela da página da fase: cada critério da seção 11 da especificação, com o teste que o comprova. Trechos de C1.2 e C2.2 que dependem de parecer ou envio ficam para a entrega 3
- [ ] Atualizar README, operação, situação dos componentes e blueprint, no artefato e na cópia
- [ ] Verificação completa e commit `docs: entrega 2 validada`
