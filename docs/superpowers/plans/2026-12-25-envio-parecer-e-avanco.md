# Envio, parecer e avanço: plano de implementação

> **Para agentes:** executar com superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, uma tarefa por vez. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** permitir que a startup envie o Plano de Negócios, receba o parecer do mentor com prazo, ajuste e acompanhe o avanço no mapa.

**Arquitetura:** a situação do documento é uma função do último envio e do último parecer, em duas tabelas só de inclusão. A linha do plano é a trava comum a gravação, envio e parecer. O mentor lê a versão enviada com um papel de banco próprio. O aviso sai de uma fila no banco, lida por cada réplica da API. As telas recebem dados e ações: no app, da API; no protótipo, da store local.

**Stack:** Next 16.5.3, React 19, Tailwind 4, TanStack Query, react-hook-form, zod 4; FastAPI, asyncpg, Pydantic 2, PostgreSQL 17. Nenhuma dependência nova.

**Especificação:** [`2026-12-24-envio-parecer-e-avanco.md`](../specs/2026-12-24-envio-parecer-e-avanco.md), aprovada em 25/12/2026. **Design system:** [`docs/design-system/`](../../design-system/README.md). **Tickets:** fase 12, [#135](https://github.com/ayslans/criarce-plano-de-negocios/issues/135) a [#143](https://github.com/ayslans/criarce-plano-de-negocios/issues/143). Os textos de cada tela estão no README do componente correspondente, em `docs/design-system/components/`, e são usados sem alteração. Este plano registra o que falta decidir.

## Restrições globais

- Antes de cada tarefa, aplicar a skill `alinhar-design-system`. Ler o guia pertinente em `node_modules/next/dist/docs/` antes de escrever rota, layout ou proxy.
- TypeScript `strict`, sem `any`. Python com `mypy --strict`. Retornos antecipados, funções curtas, ternário em linha única e nunca aninhado.
- Textos em português do Brasil, sem travessão. "IA", nunca "AI". Exemplos e testes só com dados fictícios. Os testes simulam o Resend.
- Contraste WCAG AA, foco visível, alvos de 44 px, uso completo por teclado, dois temas, sem rolagem horizontal em 360, 768, 1024 e 1440 px.
- Documento, orientação, nome e e-mail nunca vão para log, auditoria, fila ou mensagem de erro.
- Uma operação não pede a segunda conexão enquanto segura a primeira. Nenhuma chamada ao Resend ocorre com conexão presa.
- Recusa de estado: 409 com `{"erro", "motivo"}`, por `Conflito`, que deixa a chave de idempotência livre. Permissão: 403. Tipo de documento desconhecido: 404. Leituras e gravações do mentor sem vínculo: 403, "Sua conta não tem acesso a esta startup."
- Migrações só com acréscimos, em `backend/migracoes/meta/_journal.json` com `when` crescente: `0016` 1798588800000, `0017` 1798675200000, `0018` 1798761600000. `test_migrar.py` passa a conferir 17, 18 e 19.
- **Ordem das travas**, acrescentada ao comentário de `seguranca/conta.py`: depois de 6, `vinculos`, vem 7, a linha do plano. Nenhuma chave estrangeira pode tomar uma trava anterior: por isso `documento_envios.equipe_id` não referencia `equipes`, com um comentário que explica o motivo. `enviado_por` pode referenciar `users`: ninguém trava a linha da pessoa da startup e depois espera pelo vínculo.
- O protótipo do GitHub Pages não faz pedidos à API.

## Pontos de atenção na revisão

1. A representante envia dois planos diferentes ao mesmo tempo, em duas abas: só um vira o plano da jornada (tarefa 2).
2. O mentor abre a avaliação, e a startup envia de novo antes de ele concluir: o parecer não vale para um texto que ele não leu (tarefa 5).
3. A resposta do envio ou do parecer se perde, e a pessoa repete: há um só registro, e a tela mostra o resultado (tarefas 2, 4 e 5).
4. Só parte da equipe recebe o aviso antes de uma falha: a nova tentativa não duplica o e-mail de quem já recebeu (tarefa 6).
5. Todas as fases do CriarCE estão concluídas, e a fase 5 continua aberta: o mapa não anuncia o fim da jornada (tarefa 10).

## Ordem e entregas

| PR | Ramo | Tarefas | Tickets |
|---|---|---|---|
| 1. Envio e pausa | `feat/entrega-3-envio` | 1 a 4 | #135, #136 |
| 2. Parecer | `feat/entrega-3-parecer` | 5 a 9 | #137 a #140 |
| 3. Avanço | `feat/entrega-3-avanco` | 10 a 12 | #141 a #143 |

As tarefas seguem a ordem numérica, porque cada uma usa as interfaces da anterior. Na parte 1, a tela de envio existe no protótipo, e o app com servidor ainda não tem a página nem o link.

**Verificação completa**, ao fim de cada tarefa:

```powershell
npm run lint; npm run typecheck; npm run build
npx vitest run --shard="1/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
npx vitest run --shard="2/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
```

Nas tarefas de tela, também o build com `GITHUB_PAGES=1`. Nas de servidor, em `backend/`: `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`, com o Postgres de testes em `127.0.0.1:55432`. Cada tarefa segue o ciclo: teste, falha, implementação, sucesso, verificação completa e commit.

---

## Parte 1: envio e pausa

### Tarefa 1: ciclo e pausa no servidor (#135)

**Arquivos**
- Criar: `backend/migracoes/0016_envios_e_pareceres.sql`, `backend/src/criarce/documentos/__init__.py`, `documentos/ciclo.py`, `backend/tests/test_documentos.py`
- Alterar: `planos/repositorio.py`, `operacao/copiar.py`, `seguranca/conta.py` (comentário), `scripts/criar-plano-exemplo.mjs`
- Testar: `test_isolamento.py`, `test_migrar.py`, `test_rotas_planos.py`

**Produz**, em `documentos/ciclo.py`, que importa só `banco` e `erros`:

```python
type Situacao = Literal["nao-iniciado", "em-preenchimento", "em-avaliacao", "ajustes", "aceito"]
type Resultado = Literal["aceito", "ajustes"]

@dataclass(frozen=True)
class Envio:
    id: UUID
    entity_id: UUID
    versao: int
    enviado_em: datetime

@dataclass(frozen=True)
class ParecerDado:
    id: UUID
    resultado: Resultado
    prazo: date | None
    registrado_em: datetime

@dataclass(frozen=True)
class Ciclo:
    envio: Envio | None = None
    parecer: ParecerDado | None = None  # o último do último envio
    def situacao(self, tem_documento: bool) -> Situacao: ...
    def conferir_envio(self, entity_id: UUID) -> None: ...
    def conferir_parecer(self, resultado: Resultado, envio_lido: UUID, parecer_visto: UUID | None) -> None: ...

async def ler_ciclo(con: Conexao, account_hash: str, tipo: str) -> Ciclo
async def exigir_editavel(con: Conexao, account_hash: str, entity_id: UUID) -> None
```

**Decisões**
- `entities.documento_envios`: `id uuid`, `ordem bigint generated always as identity`, `account_hash`, `equipe_id`, `tipo text check (tipo ~ '^[a-z]+$')`, `entity_id`, `versao`, `natural_key_hash`, `enviado_por` (para `users`), `enviado_em default clock_timestamp()`. Chave estrangeira `(account_hash, entity_id, versao)` para `entity_versions`. `natural_key_hash` permite abrir o envelope sem ler `entity_registry`.
- `entities.pareceres`: `id uuid`, `ordem` igual, `account_hash`, `envio_id`, `resultado check in ('aceito', 'ajustes')`, `prazo date`, `mentor_id` (para `users`), `registrado_em`, `envelope bytea`, com `check ((resultado = 'ajustes') = (prazo is not null))`. Chave `(account_hash, envio_id)` para `documento_envios (account_hash, id)`, que recebe a restrição única correspondente.
- As duas têm RLS ativo e forçado, `pol_select_account` e `pol_insert_account` para `app_agent_rw`, só SELECT e INSERT, e o gatilho `security.block_mutation`. O último é sempre o de maior `ordem`.
- O tipo é `str` no ciclo e no banco. Só a rota o restringe.
- Recusas de `conferir_envio`: `documento_em_avaliacao`, `documento_aceito` e, com outro `entity_id`, `outro_plano`. De `conferir_parecer`: sem envio, `NaoEncontrado`; `envio_lido` diferente do último, `documento_alterado`; `parecer_visto` diferente do último, `parecer_alterado`; "aceito" durante os ajustes, `aguarda_novo_envio`. A conferência segue esta ordem.
- `exigir_editavel` procura o último envio daquele `entity_id` e lança `Conflito` com `documento_em_avaliacao` ("Este documento está em avaliação. A edição volta quando o parecer chegar.") ou `documento_aceito` ("Este documento foi aceito e fica só para leitura.").
- `gravar_plano` chama `exigir_editavel` logo depois de travar a linha, e isso cobre `migrar`, `importar` e `copiar`. `salvar_secao` também a chama antes de comparar a base, para que a pausa tenha precedência sobre `secao_alterada`. `Conflito` entra em `_DO_PLANO`: o comando registra a falha daquele plano e segue.
- `salvar_secao` sem base passa a lançar `secao_alterada`. O comentário `shortcut:` sai. `criar-plano-exemplo.mjs` passa a enviar `Plano-Base` com a última `Plano-Versao`.

- [ ] Testes do ciclo, sem banco, em tabela: as cinco situações e cada linha da tabela da seção 5 da especificação, com o motivo exato
- [ ] Testes com banco: `test_pausa_recusa_secao` (envio inserido, `PATCH` responde 409 e `motivo == "documento_em_avaliacao"`, versão intacta); `test_outro_plano_continua_livre`; `test_repeticao_na_pausa_devolve_o_original` (mesma chave, 200 e mesma `Plano-Versao`); `test_sem_base_e_recusado`; `test_copiar_respeita_a_pausa` (`falhas` traz o plano, os demais são copiados); `test_parecer_e_envio_so_de_inclusao` (UPDATE e DELETE falham)
- [ ] `test_isolamento.py`: as duas tabelas entram em `APPEND_ONLY` e `COM_CONTA`, com os privilégios exatos
- [ ] Implementar, verificar e fazer o commit `feat: ciclo do documento e pausa na edição`

### Tarefa 2: envio e situação no servidor (#135)

**Arquivos**
- Criar: `backend/src/criarce/planos/completude.py`, `documentos/repositorio.py`, `documentos/rotas.py`, `backend/tests/paridade/completude.json` (gerado)
- Alterar: `planos/repositorio.py`, `planos/rotas.py`, `scripts/gerar-paridade.ts`, `config.py`, `app.py`, tabela de endpoints do `README.md`
- Testar: `test_paridade.py`, `test_documentos.py`, `test_config.py`

**Produz**

```python
# planos/completude.py: os códigos de `verificarCompletude`, na mesma ordem
def pendencias(plano: Plano) -> list[str]            # ex.: ["T1.02", "T5.03"]

# config.py, em ConfigLogin
avisos: bool                                         # RESEND_API_KEY e RESEND_FROM preenchidos

# documentos/repositorio.py
async def enviar(pool: Pool, chaves: Chaves, acesso: Acesso, tipo: str, plano_id: str, versao: str, chave: str) -> None
```

```
GET  /api/documentos -> 200 { "documentos": [Documento], "avisoPorEmail": boolean }
Documento = { tipo: "plano", situacao, planoId: string|null, enviadoEm: string|null, prazo: string|null,
              mentor: string|null, representante: string|null, impedimento: Impedimento|null }
Impedimento = "sem_equipe" | "equipe_incompleta" | "sem_mentor" | "nao_representante"
POST /api/documentos/{tipo}/envio  { "planoId": string, "versao": "<documento>.<número>" } -> 201 Documento
```

**Decisões**
- `planoId` só existe depois do primeiro envio. Antes, a situação é "em-preenchimento" se há algum plano ativo.
- `impedimento` segue a ordem da lista e não inclui a completude: a tela a calcula com `verificarCompletude`, sobre o plano escolhido, e o servidor a confere de novo.
- `versao` usa o formato de `Plano-Versao`. Só a versão atual serve: outra recebe `documento_alterado`, "Um colega atualizou o plano. Confira o texto e envie de novo."
- O efeito do envio, dentro de `executar` na conta da equipe, segue esta ordem: `voltar_ao_app`; papel de quem envia (`SoRepresentante`) e número de pessoas, que a trava da participação já segura; vínculo ativo com `FOR UPDATE`; `assumir_conta`; linha do plano com `ler_plano(travar=True)`; `ler_ciclo` e `conferir_envio`; versão; `pendencias`; inclusão. O `FOR UPDATE` no vínculo, único por equipe, põe em fila dois envios de planos diferentes.
- O `Efeito` leva o `entity_id` e a versão do plano, e `delta={"envio": id}`. A resposta é a leitura atual, também na repetição.
- `na_conta_atual` envolve a gravação, como nas rotas de planos. Os auxiliares `_chave_idempotencia` e `resposta_json` são reutilizados: o primeiro perde o sublinhado.
- `gerar-paridade.ts` grava casos com cada pendência isolada, resumo só com espaços, "outros" preenchido e plano completo.

- [ ] Paridade da completude, com o mesmo resultado nos dois lados
- [ ] Testes de rota: envio completo muda a situação e grava uma linha; cada recusa da seção 5, com `motivo`; 403 para integrante, mentor e CriarCE; 404 para `requisitos`; 400 sem `Idempotency-Key`; repetição com a mesma chave responde 201 e mantém um envio
- [ ] `test_dois_planos_ao_mesmo_tempo`: dois envios simultâneos, um 201 e um 409, e um só `entity_id` em `documento_envios`
- [ ] `test_vinte_gravacoes_e_um_envio`: com `asyncio.gather`, a versão enviada contém toda gravação que respondeu 200 com versão menor ou igual a ela, e nenhuma versão maior existe
- [ ] `test_envio_e_desfazer_ao_mesmo_tempo` e `test_envio_e_encerrar_acesso_ao_mesmo_tempo`: os dois terminam, sem `DeadlockDetectedError`
- [ ] Implementar, verificar e fazer o commit `feat: envio do plano ao mentor`

### Tarefa 3: pausa nas telas do plano (#136)

**Arquivos**
- Criar: `src/features/documentos/{tipos.ts,cliente-documentos.ts,situacao.ts}`, `src/features/documentos/components/FaixaSituacao.tsx`, `src/features/documentos/__tests__/pausa.test.tsx`
- Alterar: `src/features/plano/cliente-planos.ts`, `hooks.ts`, `useFormularioSecao.ts`, `components/{AvisoConflito,PlanoCarregado}.tsx`, `src/stores/usePlanStore.ts`, `src/components/shared/{TelaFormulario,GrupoCampos,ListaDinamica}.tsx`, `contexto-rascunho.ts` e os campos numéricos, `src/features/assistente/components/AssistenteSecao.tsx`, `src/features/prototipo/components/FaixaDocumento.tsx`, `src/features/prototipo/tipos.ts`, `src/proxy.ts`
- Testar: `autosave.test.tsx`, `cliente-http.test.ts`, `conflito.test.tsx`, `shell.test.tsx`, `proxy.test.ts`

**Produz**

```ts
// tipos.ts: Situacao, Impedimento, DocumentoDaJornada e Documentos, no formato da tarefa 2. O protótipo passa a usá-los.
export const editavel = (situacao: Situacao): boolean
// cliente-documentos.ts
export const lerDocumentos: () => Promise<Documentos>
export const enviarDocumento: (tipo: "plano", pedido: { planoId: string; versao: string }, chave: string) => Promise<DocumentoDaJornada>
// situacao.ts
export const useDocumentos: () => UseQueryResult<Documentos>          // ["documentos"], relida ao voltar à aba
export const useSituacaoDoPlano: (planoId: string) => { situacao: Situacao; prazo: string | null } | null
// components/FaixaSituacao.tsx
export function FaixaSituacao(props: { situacao: Situacao; prazo: string | null })
```

**Decisões**
- `MOTIVOS`, em `cliente-planos.ts`, ganha `documento_em_avaliacao` e `documento_aceito`. O autosave trata os dois como conflito da seção: para de tentar, guarda o texto em `meu`, relê o plano e `["documentos"]`, e os campos passam a mostrar o texto enviado.
- `AvisosConflito` mostra, nesses casos, o quadro "O que você escreveu e não entrou no envio", com o trecho por seção e "Copiar texto". Quando a edição volta, o conflito passa a `secao_alterada`, com as escolhas que já existem. Nada é gravado sem a escolha da pessoa.
- `travaPlano.travado` do servidor lê o cache de `["documentos"]`. Se essa leitura falhar, a tela segue editável, e o servidor recusa.
- Só para leitura: `readOnly` em `input` e `textarea`, para o texto continuar selecionável, e `disabled` nos demais controles, pelo contexto de `contexto-rascunho.ts`. O `fieldset disabled` sai de `TelaFormulario` e de `PlanoDoPrototipo`.
- "Sugerir com IA" não é montado durante a pausa. Relatório, navegação e impressão continuam disponíveis. `BotaoSair` mantém a pergunta atual para texto não salvo.
- O matcher do proxy ganha `"/documentos/:path*"`.

- [ ] `pausa.test.tsx`: faixa com o texto exato de cada situação; `textarea` com `readonly` e sem `disabled`; sem "Sugerir com IA"; prazo e "Ver parecer" nos ajustes
- [ ] `autosave.test.tsx`: após 409 `documento_em_avaliacao`, há um só pedido, o trecho fica à vista, "Copiar texto" chama `navigator.clipboard.writeText` com ele, e a volta a "ajustes" não dispara gravação
- [ ] `proxy.test.ts`: `/documentos/plano/enviar` sem cookie vai para `/entrar`
- [ ] Implementar, conferir no navegador com duas contas fictícias, verificar e fazer o commit `feat: pausa da edição nas telas do plano`

### Tarefa 4: tela de envio (#136)

**Arquivos**
- Criar: `src/features/documentos/components/{TelaEnvio,EnvioDaApi}.tsx`, `src/features/prototipo/components/EnvioDoPrototipo.tsx`, `src/features/documentos/__tests__/envio.test.tsx`
- Remover: `src/features/prototipo/components/TelaEnvio.tsx`
- Alterar: `src/app/documentos/[tipo]/enviar/page.demo.tsx`, `prototipo/__tests__/documentos.test.tsx`

**Produz**

```tsx
type Props = {
  nome: string; mentor: string | null; representante: string | null; impedimento: Impedimento | null
  planos: { id: string; nome: string; pendencias: Pendencia[] }[]   // com um só, a escolha não aparece
  avisoPorEmail: boolean; enviado: boolean
  enviar: (planoId: string) => Promise<void>
}
export function TelaEnvio(props: Props)
```

**Decisões**
- `EnvioDaApi` chama `salvarPendentes` antes de ler cada plano com `obter`, e envia a `versao` dessa leitura. Com texto não salvo, usa `AvisoTextoNaoSalvo`. Depois do primeiro envio, `planos` traz só o plano da jornada.
- A chave de idempotência nasce no primeiro clique e só muda depois de uma resposta definitiva. Falha de rede mantém a tela e a chave.
- `documento_alterado` relê o plano e as pendências, mostra a mensagem e pede nova confirmação. As outras recusas releem `["documentos"]`, e a tela passa a mostrar o motivo.
- No protótipo, `impedimento` é sempre `null`, e `avisoPorEmail`, falso.
- `EnvioDaApi` só é usado por uma página na tarefa 8.

- [ ] `envio.test.tsx`: cada impedimento com texto e ação do README do componente; escolha sem opção marcada e aviso de que é definitiva; pendências com links; aviso por e-mail só quando verdadeiro; falha de rede seguida de repetição usa a mesma chave; fala final para um só documento
- [ ] Implementar, verificar, fazer o commit `feat: tela de envio do documento` e encerrar a parte 1 com a revisão do ramo

---

## Parte 2: parecer

### Tarefa 5: parecer e leitura do mentor no servidor (#137)

**Arquivos**
- Criar: `backend/migracoes/0017_leitura_do_mentor_e_avisos.sql`, `backend/src/criarce/documentos/pareceres.py`
- Alterar: `banco.py`, `erros.py`, `app.py`, `vinculos.py`, `mentor/rotas.py`, `documentos/rotas.py`, `README.md` (endpoints)
- Testar: `test_rotas_mentor.py`, `test_documentos.py`, `test_isolamento.py`, `test_migrar.py`

**Produz**

```python
# documentos/pareceres.py
class Parecer(BaseModel):
    id: UUID
    resultado: Resultado
    orientacao: str
    prazo: date | None
    autoria: str
    data: datetime

class PedidoDeParecer(BaseModel):
    resultado: Resultado
    orientacao: str
    prazo: date | None = None
    envioId: UUID
    parecerVisto: UUID | None = None

def hoje() -> date                                   # em Fortaleza
async def registrar(pool, chaves, acesso: Acesso, equipe_id: UUID, tipo: str, pedido: PedidoDeParecer, chave: str, avisar: bool) -> None
async def listar(con: Conexao, conta: Conta, tipo: str) -> list[Parecer]        # do mais novo ao mais antigo
async def ler_enviado(con: Conexao, conta: Conta, tipo: str) -> Plano | None    # com o papel do mentor

# banco.py
async def assumir_mentor(con: Conexao, mentor_id: UUID, account_hash: str) -> None   # app_mentor_ro
```

```
GET  /api/documentos/{tipo}/pareceres -> { "pareceres": [Parecer] }
GET  /api/mentor/startups             -> documentos: [{ tipo, situacao, enviadoEm, prazo }]
GET  /api/mentor/startups/{id}/documentos/{tipo}
     -> { startup, situacao, enviadoEm, envioId, pareceres: [Parecer], conteudo: Plano|null }
POST /api/mentor/startups/{id}/documentos/{tipo}/pareceres -> 201, com a leitura acima
```

**Decisões**
- `app_mentor_ro`: NOLOGIN, NOINHERIT, NOBYPASSRLS, concedido a `criarce_app` com `INHERIT FALSE, SET TRUE`. Só SELECT em `entity_versions`, `documento_envios`, `pareceres` e nas colunas `mentor_id`, `equipe_id` e `encerrado_em` de `vinculos`. `voltar_ao_app` limpa também `app.mentor_id`.
- `documento_envios` e `pareceres` têm, para ele, uma política com a conta atual e o vínculo ativo. A de `entity_versions`:

```sql
CREATE POLICY pol_select_mentor ON entities.entity_versions FOR SELECT TO app_mentor_ro USING (
  account_hash = security.current_account_hash() AND EXISTS (
    SELECT FROM entities.documento_envios e JOIN public.vinculos v ON v.equipe_id = e.equipe_id
    WHERE e.account_hash = entity_versions.account_hash
      AND e.entity_id = entity_versions.entity_id AND e.versao = entity_versions.version
      AND v.mentor_id = nullif(current_setting('app.mentor_id', true), '')::uuid AND v.encerrado_em IS NULL
      AND NOT EXISTS (SELECT FROM entities.documento_envios d
                      WHERE d.account_hash = e.account_hash AND d.tipo = e.tipo AND d.ordem > e.ordem)
      AND NOT EXISTS (SELECT FROM entities.pareceres p WHERE p.envio_id = e.id AND p.resultado = 'ajustes')));
```

- O efeito do parecer roda em `executar`, na conta da equipe com `usuario_id=None` e a sessão do mentor como ator. Ordem: `voltar_ao_app`; `equipes` com `FOR SHARE`; `users` do mentor com `FOR SHARE`; vínculo ativo com `FOR SHARE`, ou `SemVinculo` (403); `assumir_conta`; linha do plano; `conferir_parecer`; inclusão.
- Envelope: `selar_json({"orientacao", "autoria"}, dek, f"parecer|{account_hash}|{id}")`. A autoria é `users.name` naquele momento ou, sem nome, "Mentoria".
- Validação com 400 e `{"erro", "campo"}`: "Escolha o resultado." (`resultado`), "Escreva a orientação para a startup." e "Use até 5.000 caracteres na orientação." (`orientacao`), "Informe o prazo dos ajustes." e "Escolha uma data a partir de hoje." (`prazo`). O prazo recebido com "aceito" é ignorado.
- `hoje()` usa `timezone(timedelta(hours=-3))`: Fortaleza não tem horário de verão, e isso dispensa a base de fusos do sistema.
- `conteudo` só vem em avaliação ou aceito. A rota confere a situação antes de `ler_enviado`, e o banco confere de novo.
- `parecer_alterado`: "Este documento já recebeu outro parecer. Confira o histórico." `documento_alterado`: "A startup enviou o documento de novo. Leia o texto atual antes de avaliar." `aguarda_novo_envio`: "O aceite fica disponível depois do novo envio."
- `listar_startups` e `listar_acompanhadas` trocam por "Nome indisponível" o nome que não abre (`InvalidTag` ou `ValueError`), sem esconder as demais startups.

- [ ] Percurso por rota: enviar, pedir ajustes, corrigir o prazo, reenviar, aceitar e reabrir, com a situação conferida nos dois lados a cada passo
- [ ] Recusas: cada campo; prazo de ontem; aceitar durante os ajustes; `parecerVisto` antigo; `envioId` antigo (`documento_alterado`); sem vínculo; repetição com a mesma chave mantém um parecer
- [ ] `test_papel_do_mentor_so_le_a_versao_enviada`: consulta direta com `app_mentor_ro` devolve uma linha em avaliação, nenhuma nos ajustes, nenhuma de versão anterior ou posterior, nenhuma após o fim do vínculo e nenhuma de outra equipe. INSERT, UPDATE e `entity_registry` são negados
- [ ] `test_parecer_e_fim_do_vinculo_ao_mesmo_tempo` e `test_parecer_e_desfazer_ao_mesmo_tempo`: terminam sem impasse, e o parecer só existe se foi confirmado antes
- [ ] `test_novo_mentor_recebe_o_historico` e `test_nome_ilegivel_nao_bloqueia_a_lista`
- [ ] Implementar, verificar e fazer o commit `feat: parecer do mentor e leitura da versão enviada`

### Tarefa 6: aviso por e-mail (#138)

**Arquivos**
- Criar: `backend/src/criarce/documentos/avisos.py`, `backend/tests/test_avisos.py`
- Alterar: `login/email.py`, `banco.py`, `app.py`, `migracoes/0017_…sql`, `.env.example`, `README.md`, `CONTRIBUTING.md`, `docs/operacao.md`

**Produz**

```python
# login/email.py: `enviar_email` passa a ser `await pedir_envio(...) is None`
async def pedir_envio(http, chave, remetente, para, assunto, texto, html, chave_idempotencia: str | None = None) -> str | None   # código do erro
# documentos/avisos.py
EVENTO = "parecer.registrado"
async def processar_um(pool: Pool, http: httpx.AsyncClient, login: ConfigLogin) -> bool   # falso com a fila vazia
async def vigiar(pool: Pool, http: httpx.AsyncClient, login: ConfigLogin, intervalo_s: float = 30) -> None
```

**Decisões**
- `0017` concede `app_outbox_worker` a `criarce_app`, com `INHERIT FALSE, SET TRUE`. `registrar(..., avisar=login.avisos)` inclui `Evento(EVENTO, {"parecer": id})` só quando verdadeiro.
- Reserva: o evento pendente e vencido mais antigo, com `FOR UPDATE SKIP LOCKED`. Na mesma transação, `attempts + 1` e `next_retry_at` em 2 min, 10 min, 1 h, 6 h e 10 min, conforme a tentativa. Depois do commit, uma leitura curta busca os endereços das pessoas ativas, e a conexão é solta.
- Um evento reservado com cinco tentativas já feitas, ou com nova tentativa a mais de 23 horas da criação, vai para `dead_letter`, com o último código ou `sem_resposta`.
- Chave do Resend: `parecer/{event_id}/{usuario_id}`. O erro `invalid_idempotent_request` conta como entregue: a chave já foi usada para esta pessoa, com outro endereço. Uma falha com alguém deixa o evento pendente, e as pessoas já atendidas recebem a mesma chave.
- Equipe sem pessoas ativas: `published`, sem envio.
- `vigiar` roda como tarefa do `ciclo` de `app.py`, só com `login.avisos`, e é cancelada no encerramento. Uma exceção vai para o log por `sem_mensagem`, e o laço continua.
- Assunto e corpo da seção 8.1 da especificação. O link é a origem do app seguida de `/planos`.

- [ ] Testes: um e-mail por pessoa; duas réplicas ao mesmo tempo enviam uma vez; falha da segunda pessoa e nova tentativa com chaves iguais; quinta falha vai para `dead_letter` com o código; reserva abandonada é retomada; quem saiu não recebe; sem `RESEND_FROM` não há evento, e `avisoPorEmail` é falso; o parecer responde 201 com o Resend fora do ar
- [ ] O corpo do e-mail e o `payload` não contêm orientação, resultado, prazo nem nomes. Nenhum log traz endereço
- [ ] Implementar, verificar e fazer o commit `feat: aviso por e-mail de parecer novo`

### Tarefa 7: área do mentor (#139)

**Arquivos**
- Criar: `src/features/mentor/components/{TelaAvaliacoes,TelaAvaliar,AvaliacoesDaApi,AvaliarDaApi}.tsx`, `src/features/documentos/components/CartaoParecer.tsx`, `src/app/mentor/[startup]/[tipo]/page.tsx`, `src/features/mentor/__tests__/avaliar.test.tsx`
- Remover: `src/app/mentor/[documento]/`, `AvaliacoesDoMentor.tsx`, e as versões equivalentes de `src/features/prototipo/components/`, que passam a fornecer só os dados
- Alterar: `cliente-mentor.ts`, `TelaStartupsMentor.tsx`, `src/app/mentor/page.tsx`, testes do protótipo e de startups

**Produz**

```ts
export type Parecer = { id: string; resultado: "aceito" | "ajustes"; orientacao: string; prazo: string | null; autoria: string; data: string }
export type DocumentoDoMentor = { startup: string; situacao: Situacao; enviadoEm: string | null; envioId: string | null; pareceres: Parecer[]; conteudo: BusinessPlan | null }
export const lerDocumentoDoMentor: (startup: string, tipo: "plano") => Promise<DocumentoDoMentor>
export const registrarParecer: (startup: string, tipo: "plano", pedido: PedidoDeParecer, chave: string) => Promise<DocumentoDoMentor>
export const ordenarAvaliacoes: (startups: StartupDoMentor[]) => Avaliacao[]   // regra de TelaAvaliacoes
```

**Decisões**
- Um só endereço, `/mentor/[startup]/[tipo]`, para os dois ambientes, porque dois nomes de parâmetro no mesmo nível não convivem no Next. O protótipo gera os seus pares; no servidor, tipo diferente de `plano` responde 404.
- `Parecer` do protótipo ganha `id`, com `catch` no schema para os registros já guardados no navegador.
- `parecerSchema` sai de `TelaAvaliar` do protótipo e ganha o limite de 5.000 caracteres. "Hoje" é a data em `America/Fortaleza`.
- Recusa `parecer_alterado` ou `documento_alterado`: relê o documento e mantém o que foi digitado. Falha de rede mantém também a chave. `campo` leva a mensagem ao campo.
- 403 na leitura mostra "Sua conta não tem acesso a esta startup.", com o link para "Avaliações".
- A orientação é texto, com `whitespace-pre-line`. O teste usa `<b>` e confere que ele aparece como foi escrito.

- [ ] Testes: ordem das três faixas; ajustes sem conteúdo, com histórico e "Corrigir parecer", sem "Aceito"; aceito com "Reabrir documento"; prazo só nos ajustes; texto preservado nas recusas e na falha de rede; falha de leitura distinta de lista vazia; `TelaStartupsMentor` com as cinco situações
- [ ] Implementar, conferir por teclado e nas quatro larguras, verificar e fazer o commit `feat: avaliação de documentos pelo mentor`

### Tarefa 8: parecer e Meus documentos na startup (#140)

**Arquivos**
- Criar: `src/features/documentos/components/{TelaParecer,ParecerDaApi,TelaDocumentos,DocumentosDaApi}.tsx`, `src/features/documentos/__tests__/{parecer,documentos}.test.tsx`
- Alterar: `src/app/documentos/` (layout e páginas), `src/app/(dashboard)/planos/page.tsx`, `cliente-documentos.ts`, `src/features/equipe/components/TelaEquipe.tsx`, componentes equivalentes do protótipo

**Produz:** `lerPareceres(tipo: "plano"): Promise<Parecer[]>`; `ordemDoIvo(documentos: DocumentoDaJornada[]): DocumentoDaJornada | null`, com a prioridade de E4.3; `prazoPorExtenso(prazo: string, hoje: string): string`, com "Ajustes até …" ou "O prazo era …".

**Decisões**
- `enviar` e `parecer` passam de `page.demo.tsx` a `page.tsx`, com a escolha por `modoDemo` e, no servidor, só o tipo `plano`. `[tipo]/page.demo.tsx` continua só no protótipo. O layout segue a mesma regra. Conferir em `node_modules/next/dist/docs/` os limites de `generateStaticParams` com `output: "export"`.
- `TelaDocumentos` recebe os documentos, os rascunhos e as ações. A lista de planos atual, com criação, continua dentro de `DocumentosDaApi`.
- Aceito leva à tela do parecer com o desenho de `TelaAceito`. O selo entra na tarefa 11.
- "Desfazer equipe" acrescenta a frase sobre envios só quando há algum envio. Sem essa leitura, a frase aparece.

- [ ] Testes: cada situação com a sua ação; prazo vencido; histórico do mais novo ao mais antigo; fala durante a nova avaliação; falha de leitura com "Tentar novamente" e nunca como falta de parecer; rascunhos sem situação; envio alcançável a partir de "Enviar ao mentor"
- [ ] Implementar, percorrer o ciclo no app com contas fictícias e no build do protótipo, verificar e fazer o commit `feat: parecer e situação em Meus documentos`

### Tarefa 9: fim da edição do consultor (#140)

**Arquivos**
- Remover: `src/components/shared/AvaliacaoConsultor.tsx`, `src/features/estrategico/components/FormularioParecer.tsx`, `src/app/(dashboard)/planos/[id]/parecer/`
- Alterar: `src/lib/etapas.ts`, `src/features/plano/progresso.ts`, `TelaFormulario.tsx`, `TelaDreIndicadores.tsx`, `Relatorio.tsx`, `AvaliacoesEtapa.tsx`, `AvisoConflito.tsx`, `orientacoes.ts`, os formulários que passam `blocoAvaliacao`, `docs/fases/`
- Testar: `progresso`, `relatorio`, `estrategico`, `orientacoes`, `shell`

**Decisões**
- A etapa 6 se chama "Relatório", tem só a T6.02 e não entra em `progresso`, no menu nem no total.
- O schema e as seções `avaliacoes` e `parecer` permanecem: os dados gravados continuam válidos e aparecem no relatório só quando houver conteúdo. O endereço antigo do parecer redireciona para o relatório.
- Um texto de avaliação ainda não salvo nesta aba continua com o aviso de conflito, pelo nome "Avaliação do consultor".

- [ ] Testes: nenhuma tela do plano oferece campo do consultor; relatório com e sem conteúdo; progresso de um plano completo é 100, sem `NaN`; o menu mostra a etapa 6 sem percentual
- [ ] Implementar, verificar, fazer o commit `refactor: retira a edição da avaliação do consultor` e encerrar a parte 2 com a revisão do ramo

---

## Parte 3: avanço

### Tarefa 10: conclusões e avanço no servidor (#141)

**Arquivos**
- Criar: `backend/migracoes/0018_fase_conclusoes.sql`, `backend/src/criarce/jornada/{fases,avanco}.py`, `backend/tests/test_avanco.py`
- Alterar: `jornada/rotas.py`, `administracao/rotas.py`, `vinculos.py`, `README.md` (endpoints)

**Produz**

```python
# jornada/fases.py: a única tabela de fases e selos do servidor
@dataclass(frozen=True)
class Fase:
    numero: int
    titulo: str
    selo: str
    conquista: str
    documento: str | None = None      # 2: "plano"; 5: "requisitos"
FASES: tuple[Fase, ...]

# jornada/avanco.py
def proximo_passo(situacao: Situacao, prazo: date | None, concluidas: Collection[int]) -> Proximo | None
async def concluir(con: Conexao, equipe_id: UUID, fase: int, autor: UUID) -> bool
async def desfazer(con: Conexao, equipe_id: UUID, fase: int, autor: UUID) -> bool
```

```
GET /api/jornada/avanco -> { fases: [{ numero, concluidaEm: string|null, selo: { nome, texto }|null }],
                             proximo: { tipo: "parecer"|"continuar"|"comecar"|"criarce", fase, prazo: string|null }|null }
POST /api/administracao/startups/{id}/fases/{n}/concluir | /desfazer -> 204
GET /api/administracao/startups -> cada startup ganha fases: [{ numero, concluidaEm, por }]
```

**Decisões**
- `fase_conclusoes`: `id`, `equipe_id`, `fase check (fase between 1 and 11 and fase not in (2, 5))`, `concluida_por`, `concluida_em`, `desfeita_por`, `desfeita_em`. Índice único `(equipe_id, fase)` onde `desfeita_em is null`. Gatilho e permissões iguais aos de `vinculos`.
- `concluir` e `desfazer` travam primeiro a linha de `equipes`. Equipe encerrada: `equipe_encerrada`. Fase 2 ou 5: `fase_por_documento`, com o texto da TelaAdministracao. Fora de 1 a 11: 404. Repetir não muda nada nem gera auditoria. Os atos são `fase.concluir` e `fase.desfazer`, com equipe e número.
- A fase 2 é concluída na data do último parecer, quando ele é de aceite. `proximo` dos documentos aponta para a fase 2.
- Em avaliação ou aceito, `proximo` é a primeira fase aberta do CriarCE. Sem nenhuma, é `null`.
- Quem não tem equipe recebe o avanço da própria conta, sem conclusões. A lista da administração não traz as fases 2 e 5.

- [ ] Testes de `proximo_passo` em tabela, incluindo prazo vencido e a fase 5 como única aberta (`None`)
- [ ] Testes de rota: aceite conclui só a fase 2, e reabrir retira a conclusão e o selo; aceitar de novo devolve; conclusão e desfazer simultâneos ou repetidos; 403 para startup e mentor; equipe nova não herda conclusões da desfeita
- [ ] `test_fases_iguais_as_do_app`: os títulos de `FASES` conferem com `src/features/jornada/fases.ts`, por um caso em `gerar-paridade.ts`
- [ ] Implementar, verificar e fazer o commit `feat: conclusão de fases e avanço da jornada`

### Tarefa 11: mapa, selos e administração (#142)

**Arquivos**
- Criar: `src/components/ui/selo.tsx`, `src/features/jornada/{avanco.ts,selos.ts}`, `src/features/administracao/components/FasesDaStartup.tsx`
- Alterar: `jornada/components/{TelaMapa,JornadaDaConta}.tsx`, `components/ui/cartao-fase.tsx`, `administracao/{tipos.ts,cliente-administracao.ts}`, `administracao/components/{LinhaStartup,AdministracaoDaApi}.tsx`, `documentos/components/TelaParecer.tsx`, `prototipo/store.ts`
- Testar: `design-system.test.tsx`, `mapa.test.tsx`, `administracao.test.tsx`, `prototipo/__tests__/{store.test.ts,telas-jornada.test.tsx}`

**Produz**

```tsx
export function Selo(props: { nome: string; texto: string })
export type Avanco = { fases: FaseDoMapa[]; proximo: Proximo | null }      // formato da tarefa 10
export const lerAvanco: () => Promise<Avanco>                             // chave ["avanco"]
export const calcularAvanco: (documentos: DocumentoDaJornada[], conclusoes: Record<number, string>) => Avanco   // só no protótipo
// AcoesAdministracao ganha: concluirFase(startupId, fase), desfazerFase(startupId, fase)
```

**Decisões**
- `selos.ts` guarda nomes e textos só para o protótipo. No app, eles vêm da API. O caso de paridade da tarefa 10 confere também esses textos.
- Falha em `["avanco"]`: as 11 fases continuam à vista, sem etiqueta, com "Não foi possível carregar o seu avanço." e "Tentar novamente". O próximo passo e os selos não aparecem.
- "Você concluiu as 11 fases da jornada." aparece só com 11 conclusões. Com `proximo` nulo e fase aberta, o bloco não aparece.
- `["avanco"]` e `["documentos"]` são invalidados depois do envio e ao voltar à aba.
- No protótipo, `conclusoes` entra no estado com `catch` próprio, para preservar o que o navegador já guarda. Rafael registra e desfaz.
- As confirmações usam `Confirmacao`, com o nome da startup e o da fase, e os textos da TelaAdministracao.

- [ ] Testes: ordem Ivo, próximo passo, fases e selos; etiquetas "Próximo passo" e "Concluída"; sem seção de selos vazia; falha do avanço; confirmação e desfazer; fases 2 e 5 sem ação; selo junto do parecer aceito; estado antigo do protótipo preservado
- [ ] Implementar, verificar e fazer o commit `feat: avanço, selos e conclusão de fases nas telas`

### Tarefa 12: validação e documentação (#143)

**Arquivos**
- Alterar: `scripts/smoke-stack.sh`, `README.md`, `docs/operacao.md`, `docs/fases/`, `backend/tests/test_documentos.py`

**Decisões**
- A validação usa uma stack descartável, `criarce-teste-e3`, com portas próprias, contas fictícias e Resend simulado. A stack `criarce`, com dados reais, não é usada.
- O teste com segundo tipo chama `ler_ciclo`, `enviar` e `registrar` com `tipo="simulado"`, sem alterar o módulo. Nele, o conteúdo é um plano, porque a guarda de outros formatos chega na entrega 4.
- `docs/operacao.md` explica `RESEND_FROM`, a consulta de eventos em `dead_letter` e a preservação das versões enviadas por #47.

- [ ] `test_segundo_tipo_percorre_o_ciclo` e `test_nada_vaza`: depois do percurso, um marcador único no plano e outro na orientação não aparecem em log, `agent_action_log`, `transactions`, `outbox_events` nem no e-mail simulado
- [ ] Nos containers: percurso completo com duas pessoas, mentor e CriarCE; queda do banco e do Resend no meio; fim do vínculo durante a avaliação; `smoke-stack.sh` com envio, parecer, avanço e a recusa de gravação na pausa
- [ ] No navegador: V1.1 a V1.8 no protótipo, teclado, dois temas e quatro larguras em todas as telas novas
- [ ] Conferir os 15 critérios da seção 11 da especificação, um a um, e o alinhamento final com o design system
- [ ] Remover a stack de teste, fazer o commit `docs: validação da entrega 3` e encerrar com a revisão do ramo
