# Jornada Hard, entrega 1: plano de implementação

> **Para agentes:** executar com superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, uma tarefa por vez. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** levar ao app com servidor a marca e a paleta da Jornada Hard, as boas-vindas, a trilha, o mapa das 11 fases e Meus documentos.

**Arquitetura:** as telas do protótipo passam para `src/features/jornada/` e leem um contexto, `useJornada()`. No app, o contexto é alimentado pela API; no protótipo, pela store local. A API guarda uma linha cifrada por conta, com RLS.

**Stack:** Next 16.5.3, React 19, Tailwind 4, TanStack Query, react-hook-form, zod 4; FastAPI, asyncpg, Pydantic 2, PostgreSQL 17. Nenhuma dependência nova.

**Especificação:** [`2026-12-24-jornada-hard-design.md`](../specs/2026-12-24-jornada-hard-design.md), aprovada em 24/12/2026. **Design system:** [`docs/design-system/`](../../design-system/README.md). **Tickets:** fase 10, [#106](https://github.com/ayslans/criarce-plano-de-negocios/issues/106). Os critérios de aceite completos estão em cada ticket; este plano registra as decisões que eles deixam ao executor.

## Restrições globais

- Antes de cada tarefa, aplicar a skill `alinhar-design-system`. As tarefas 2, 3 e 6 atualizam o design system (artefato e cópia em `docs/design-system/`) antes do código.
- Ler o guia pertinente em `node_modules/next/dist/docs/` antes de escrever rota, metadados ou proxy.
- TypeScript `strict`, sem `any`. Python com `mypy --strict`. Retornos antecipados, funções curtas, ternário em linha única e nunca aninhado.
- Textos em português do Brasil, sem travessão. "IA", nunca "AI". Exemplos e testes só com dados fictícios.
- Contraste WCAG AA, foco visível, alvos de 44 px, uso completo por teclado, movimento desligado com `prefers-reduced-motion`. Sem rolagem horizontal em 360, 768, 1024 e 1440 px.
- Perfil e trilha não vão para log, mensagem de erro nem OpenAI. CPF, RG, CNPJ, raça, gênero e data de nascimento não são pedidos nem aceitos.
- As telas e os cálculos do plano permanecem iguais, exceto a marca, a barra superior, a paleta e a cor da receita no gráfico anual. O PDF mantém as cores atuais.
- O protótipo do GitHub Pages mantém o mesmo percurso e não faz pedidos à API. `/mentor` e `/documentos` continuam só nele.

## Pontos de atenção na revisão

1. Trilha trocada em uma aba depois de o perfil mudar em outra: o perfil novo permanece (tarefa 6).
2. Sessão encerrada, ou falha na releitura automática, com o formulário em edição: a tela e o texto digitado permanecem (tarefa 6).
3. Conta existente que abre `/jornada` com o banco fora do ar: vê o erro e "Tentar novamente", nunca as boas-vindas (tarefa 7).
4. Nome da conta Google com mais de 120 caracteres ou só com espaços: a sugestão é cortada ou omitida (tarefa 5).
5. Relatório impresso com o tema escuro ativo: sai nas mesmas cores de hoje (tarefa 1).

## Ordem e entregas

| PR | Tarefas | Tickets |
|---|---|---|
| 1. Marca e cores | 1 a 4 | #107, #108, #109, #110 |
| 2. Dados | 5 | #112 |
| 3. Percurso | 6 a 9 | #113, #114, #115, #116 |
| 4. Validação | 10 | #117, com a decisão de #111 |

A tarefa 5 não depende das anteriores. As tarefas 6 a 9 entram juntas, para que `/jornada` nunca chegue incompleta à `main`. A decisão #111 é do CriarCE e pode ocorrer a qualquer momento antes da tarefa 10.

**Verificação completa**, ao fim de cada tarefa:

```powershell
npm run lint; npm run typecheck; npm run build
npx vitest run --shard="1/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
npx vitest run --shard="2/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
```

Nas tarefas de tela, também o build do protótipo, com `GITHUB_PAGES=1`. Na tarefa 5 e na 9, em `backend/`: `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`, com o Postgres de testes em `127.0.0.1:55432`.

---

### Tarefa 1: paleta no app inteiro (#107)

**Arquivos**
- Alterar: `src/app/globals.css`, `src/app/layout.tsx`, `docs/tokens.json`, `src/components/layout/Sidebar.tsx`, `src/components/layout/MenuMovel.tsx`
- Testar: `src/app/__tests__/tokens.test.ts`

**Produz:** os tokens abaixo em `:root` e `.dark`, sem o atributo `data-prototipo`.

| Papel | Claro | Escuro |
|---|---|---|
| `fundo` | `#FFFFFF` | `#161A1E` |
| `superficie` | `#F4F6F7` | `#1F252A` |
| `superficie-elevada` | `#FFFFFF` | `#282F35` |
| `borda` | `#7A828A` | `#7F8891` |
| `texto` | `#161A1E` | `#F4F6F7` |
| `texto-suave` | `#4A535B` | `#A9B2BA` |
| `acao` | `#161A1E` | `#2AAAE2` |
| `acao-texto` | `#FFFFFF` | `#161A1E` |
| `acao-hover` | `#2AAAE2` | `#FFFFFF` |
| `acao-hover-texto` | `#161A1E` | `#161A1E` |
| `link`, `foco`, `positivo`, `info`, `verde-texto` | `#126A97` | `#2AAAE2` |
| `negativo`, `alerta` | `#C80000` | `#FF7A7A` |
| `destaque` | `#2AAAE2` | `#2AAAE2` |

**Decisões**
- `globals.css` e `docs/tokens.json` usam o valor hexadecimal final, e não `var()`, para que o teste compare os dois arquivos sem interpretar CSS. `verde-ceara` e `marinho` não mudam.
- O bloco `@media print` ganha `--link: #1679AC` e `--acao-hover-texto: #FFFFFF`. Os demais valores dele ficam como estão.
- Em `docs/tokens.json`: primitivos `grafite` `#161A1E`, `azul-500`, `vermelho-marca`, `branco` e `verde-ceara`; `hoverBotao.fundo` passa a `azul-500`; títulos e texto registram a pilha de fonte do sistema de `--font-sans`; a nota dos semânticos descreve a regra nova.

- [ ] Reescrever `tokens.test.ts`: `define a cor de ação de cada tema` espera `#161A1E` e `#2AAAE2`; `os tokens seguem o design system` compara `tokens.json` com `docs/design-system/tokens.css`, resolvendo `var()` de um nível ou mais; `contraste AA` inclui `acao-hover-texto` sobre `acao-hover` e `link` sobre `fundo` e `superficie`; `a impressão mantém as cores` confere no bloco de impressão `--acao: #1679AC`, `--link: #1679AC`, `--positivo: #0B7A3F`, `--negativo: #C9272D` e `--acao-hover-texto: #FFFFFF`; `não resta data-prototipo em globals.css`
- [ ] Rodar `npx vitest run src/app/__tests__/tokens.test.ts` e ver a falha
- [ ] Implementar e ver o teste passar
- [ ] Conferir no navegador, nos dois temas: entrada, lista, uma tela de cada etapa, menu lateral e gaveta. O vermelho do logo aparece só em formas; textos e erros usam `negativo`
- [ ] Conferir a impressão do relatório a partir do tema escuro
- [ ] Verificação completa e commit `feat: paleta da Jornada Hard no app inteiro`

### Tarefa 2: marca e barra superior (#108)

**Arquivos**
- Alterar: `src/components/layout/Topbar.tsx`, `src/features/entrada/components/TelaEntrada.tsx`, `src/app/layout.tsx`, `README.md`, `docs/design-system/components/BarraSuperior/README.md`
- Testar: `src/components/layout/__tests__/shell.test.tsx`, `src/features/entrada/__tests__/entrada.test.tsx`, `src/features/prototipo/__tests__/entrada-prototipo.test.tsx`

**Decisões**
- `Topbar` tem uma só aparência: grafite, `fio-logo`, logo à esquerda, "Jornada Hard", trilha de navegação e "Sair". As condições de `modoDemo` saem.
- Em 360 px, nas telas do plano, o nome fica acessível e oculto (`sr-only sm:not-sr-only`), para caber com o menu, a trilha e "Sair". O README da BarraSuperior registra essa regra antes do código.
- Título da aba: "CriarCE · Jornada Hard". Descrição: "A jornada guiada das startups cearenses de hardware, da ideia ao DemoDay."
- Capa e rodapé do PDF continuam "Plano de Negócios".

- [ ] Atualizar o design system
- [ ] Ajustar os testes: `mostra a marca e o nome no topo` espera "Jornada Hard" e o logo antes da trilha no documento; a entrada mostra "Jornada Hard" com e sem `modoDemo`; o relatório ainda traz "Plano de Negócios"
- [ ] Ver a falha, implementar, ver passar
- [ ] Conferir 360 px, foco visível sobre o grafite e alvos de 44 px
- [ ] Verificação completa e commit `feat: marca Jornada Hard e barra superior grafite`

### Tarefa 3: receita e lucro com cores distintas (#109)

**Arquivos**
- Alterar: `src/features/financeiro/components/GraficoReceitaLucro.tsx`, `src/app/globals.css`, `docs/tokens.json`, `docs/design-system/README.md`, `docs/design-system/tokens.json`
- Testar: `src/app/__tests__/tokens.test.ts`, `src/features/financeiro/__tests__/dre.test.tsx`

**Produz:** token `serie-receita`, com a classe `bg-serie-receita`: claro `#161A1E`, escuro `#F4F6F7`, impressão `#1679AC`.

- [ ] Registrar no design system: receita em `serie-receita`, lucro em `positivo`, prejuízo em `negativo`, sempre com legenda em texto
- [ ] Testes: `serie-receita` difere de `positivo` e tem 3:1 sobre `fundo` nos dois temas; o bloco de impressão a mantém em `#1679AC`; os quadrados da legenda têm `bg-serie-receita` e `bg-positivo`
- [ ] Ver a falha, trocar `--info` por `--serie-receita` na barra e na legenda, ver passar
- [ ] Verificação completa e commit `fix: receita e lucro com cores distintas no gráfico anual`

### Tarefa 4: página viva do design system (#110)

**Arquivos**
- Criar: `src/app/design-system/page.tsx`, `src/app/design-system/Vitrine.tsx`, `src/components/ui/__tests__/design-system.test.tsx`

**Decisões**
- `page.tsx` exporta `metadata = { title: "Design system · Jornada Hard", robots: { index: false } }` e mostra `Vitrine`, componente de cliente.
- `Vitrine` traz, em seções com título: cores (nome do token e amostra), tipos de texto, `Personagem` nas cinco poses, `CartaoEscolha`, `Passos`, `Etiqueta` nos cinco tons, `CartaoFase` e os campos `telefone` e `confirmacao` de `CampoFormulario`, dentro de um `FormProvider`. `ThemeToggle` fica no topo.
- Nenhum pedido de rede e nenhuma leitura de sessão.

- [ ] Teste: a página mostra os cinco componentes e os dois campos, `metadata.robots` é `{ index: false }` e `fetch` não é chamado
- [ ] Ver a falha, implementar, ver passar
- [ ] Conferir sem sessão, nos dois temas e nas quatro larguras, no app e no build do protótipo
- [ ] Verificação completa e commit `feat: página viva do design system`

### Tarefa 5: perfil e trilha na API (#112)

**Arquivos**
- Criar: `backend/migracoes/0011_jornada.sql`, `backend/src/criarce/jornada/__init__.py`, `schema.py`, `repositorio.py`, `rotas.py`, `backend/tests/test_rotas_jornada.py`
- Alterar: `backend/migracoes/meta/_journal.json`, `backend/src/criarce/app.py`, `backend/tests/test_isolamento.py`, `backend/tests/test_migrar.py`, `scripts/smoke-stack.sh`, a tabela de endpoints do `README.md`

**Produz**

```
GET /api/jornada -> 200 { "jornada": Jornada | null, "nomeSugerido": string | null }
PUT /api/jornada    Jornada -> 200 Jornada
Jornada = { perfil: { nome, startup, papel, cidade, telefone, maiorDeIdade }, trilha: "ideacao" | "tracao" | null }
```

```python
# schema.py: strict, extra="forbid"; textos aparados com ESPACOS_JS antes do limite
class Perfil(BaseModel): ...
class Jornada(BaseModel): ...

# repositorio.py
class RepositorioJornada:
    def __init__(self, pool: Pool, chaves: Chaves, acesso: Acesso | None) -> None: ...
    async def ler(self) -> Jornada | None: ...
    async def gravar(self, jornada: Jornada) -> Jornada: ...
    async def nome_sugerido(self) -> str | None: ...
```

**Decisões**
- Tabela `entities.jornadas`: `account_hash` como chave primária e referência a `security.accounts`, `pii_envelope bytea not null`, `created_at` e `updated_at` com padrão `now()`. Gatilho `security.touch_updated_at()`. RLS ativa e forçada, com políticas de leitura, inserção e alteração como as de `0006`. Para `app_agent_rw`: `SELECT`, `INSERT` e `UPDATE (pii_envelope)`; sem `DELETE`.
- No `_journal.json`: `idx` 11, `when` 1798156800000, `tag` `0011_jornada`. O `migrar` só aplica o que tem `when` maior que o último.
- Envelope com `selar_json` e contexto `f"{account_hash}|jornada"`. Gravação em um único `insert ... on conflict (account_hash) do update`.
- Sem `Idempotency-Key`: o `PUT` substitui a jornada inteira, e repetir o pedido mantém uma linha e o mesmo conteúdo.
- Corpo ilegível ou inválido responde 400 com `{"erro": "Pedido inválido."}`, sem citar campo nem valor. A tela já valida as mesmas regras.
- Telefone: vazio, ou só números, espaços, parênteses e hífens, com 10 ou 11 dígitos. Guarda-se o texto aparado.
- `nomeSugerido`: `users.name` aparado e cortado em 120 caracteres; `null` se vazio ou sem login ativo.
- A resposta usa `json_js`, como em `planos/rotas.py`. `chaves_do_app` é reaproveitada.

- [ ] Escrever `test_rotas_jornada.py`: leitura vazia devolve `{"jornada": null, "nomeSugerido": null}`; `PUT` e `GET` devolvem a mesma jornada; repetir o `PUT` mantém uma linha; cada regra de campo recusada com 400 e nada gravado, em testes parametrizados (vazio, 121 e 81 caracteres, telefone com 9 e 12 dígitos, `maiorDeIdade` falso e `1`, trilha desconhecida, campo extra `cpf`); 401 sem Bearer nas duas rotas; 403 em conta inativa e de outra origem; 503 com o banco fora; Bruno não lê a jornada de Ana; nenhum valor do perfil no log nem em `pii_envelope`; nome Google com 200 caracteres sai com 120, e só com espaços sai `null`
- [ ] Em `test_isolamento.py`: incluir a tabela em `COM_CONTA` e `inserir_tudo`, e `entities.jornadas:UPDATE(pii_envelope)` nas concessões esperadas. Em `test_migrar.py`: um banco parado na `0010`, com conta e plano, recebe a `0011` sem perder linhas
- [ ] Rodar `uv run pytest tests/test_rotas_jornada.py tests/test_isolamento.py tests/test_migrar.py -q` e ver a falha
- [ ] Implementar e ver passar
- [ ] Em `limpar()` de `scripts/smoke-stack.sh`, apagar de `entities.jornadas` antes de `security.accounts`
- [ ] Verificação completa e commit `feat: perfil e trilha da conta na API`

### Tarefa 6: boas-vindas e trilha no app (#113)

**Arquivos**
- Mover com `git mv`, ajustando os imports:
  - `src/features/prototipo/components/TelaBoasVindas.tsx`, `TelaTrilha.tsx` e `TelaMapa.tsx` para `src/features/jornada/components/`
  - `src/features/prototipo/fases.ts` para `src/features/jornada/fases.ts`
  - `src/features/prototipo/components/BarraJornada.tsx` para `src/components/layout/BarraJornada.tsx`
  - `src/features/prototipo/components/TituloTela.tsx` para `src/components/layout/TituloTela.tsx`
  - `layout.demo.tsx`, `boas-vindas/page.demo.tsx` e `trilha/page.demo.tsx` de `src/app/jornada/` para `layout.tsx` e `page.tsx`
- Criar em `src/features/jornada/`: `tipos.ts`, `schema.ts`, `cliente-jornada.ts`, `contexto.ts`, `components/JornadaDaConta.tsx`, `components/AvisoFalha.tsx`, `__tests__/`; em `src/features/prototipo/components/`: `JornadaDoPrototipo.tsx`
- Alterar: `src/features/prototipo/tipos.ts`, `src/proxy.ts`, `src/lib/etapas.ts`, `scripts/smoke-stack.sh`, `docs/design-system/components/BarraSuperior/` e `TelaBoasVindas/README.md`
- Testar: `src/features/jornada/__tests__/`, `src/__tests__/proxy.test.ts`, `src/components/layout/__tests__/shell.test.tsx`, `src/features/prototipo/__tests__/telas-jornada.test.tsx`

**Consome:** `GET` e `PUT /api/jornada` (tarefa 5).

**Produz**

```ts
// tipos.ts: Perfil, Trilha e primeiroNome saem de prototipo/tipos.ts para cá
export type Jornada = { perfil: Perfil; trilha: Trilha | null }
export type LeituraJornada = { jornada: Jornada | null; nomeSugerido: string | null }

// cliente-jornada.ts
export const lerJornada: () => Promise<LeituraJornada>
export const gravarJornada: (mudanca: Partial<Jornada>) => Promise<Jornada>

// contexto.ts
export type FonteJornada = {
  jornada: Jornada | null
  nomeSugerido: string | null
  salvar: (mudanca: Partial<Jornada>) => Promise<void>
  abrirFase: (slug: string) => { href: string; onClick?: () => void }
}
export const ContextoJornada: Context<FonteJornada | null>
export function useJornada(): FonteJornada // lança erro fora do contexto
```

**Decisões**
- `layout.tsx` escolhe a fonte: em `modoDemo`, `GuardaPrototipo` com `JornadaDoPrototipo`; no app, `JornadaDaConta`. As telas não conhecem `modoDemo`.
- `gravarJornada` lê a jornada atual, aplica a mudança e envia o resultado. Assim, trocar a trilha em uma aba não desfaz o perfil editado em outra.
- `JornadaDaConta` usa a consulta `["jornada"]` com `repetirConsulta`. Decide pelo dado, e não pelo erro: com dado em memória, uma releitura que falha não desmonta a tela. Sem dado: "Carregando sua jornada", ou "Não foi possível carregar sua jornada." com "Tentar novamente". Sessão expirada na primeira leitura leva a `irParaEntrada()`; com edições pendentes de um plano, mostra `AvisoPendencias`, como em `ListaPlanos`.
- `salvar` atualiza o cache antes de resolver, para que a tela seguinte já encontre o dado. No protótipo, chama `salvarPerfil` e `escolherTrilha`.
- `abrirFase`: no app, `{ href: "/planos" }`; no protótipo, o destino e o `iniciarPlano` de hoje.
- `AvisoFalha` recebe o erro e mostra, com `role="alert"`, "Não foi possível salvar. Confira a conexão e tente novamente." ou "Sua sessão expirou. Entre de novo em outra aba e tente novamente aqui.", este com `LinkEntrarEmOutraAba`. Durante o envio, os botões ficam desativados.
- `nomeSugerido` preenche o campo Nome só quando não há perfil. A fala inicial do Ivo continua a apresentação; ela muda ao sair do campo.
- `BarraJornada` mostra "Sair" também no passo a passo e `ThemeToggle` em todas as variantes, nos dois modos. As duas mudanças ampliam a BarraSuperior e entram primeiro no design system, com prévia nos dois temas e em 360 px.
- `proxy.ts`: `matcher: ["/planos/:path*", "/jornada/:path*"]`. `analisarCaminho` devolve `{ planId: "", slug: "" }` fora de `/planos`.

- [ ] Atualizar o design system: BarraSuperior e as duas mensagens de falha em TelaBoasVindas
- [ ] Mover os arquivos sem mudar comportamento e ver `telas-jornada.test.tsx` passar só com imports e contexto ajustados
- [ ] Escrever os testes de `cliente-jornada`: `gravarJornada({ trilha: "tracao" })` relê e envia o perfil mais novo
- [ ] Escrever os testes de `JornadaDaConta`: carregamento; erro com nova tentativa que recupera; sessão expirada na primeira leitura; releitura com 401 mantém o formulário e o texto digitado
- [ ] Escrever os testes das telas: `nomeSugerido` no campo com a apresentação do Ivo intacta; fala trocada ao sair do campo; falha de rede mantém os campos e a segunda tentativa grava; sessão expirada mostra o link; trilha sem perfil leva às boas-vindas; "Trilha atual" na gravada e nenhuma marcada na primeira visita
- [ ] Ajustar `proxy.test.ts` (novo `matcher`) e `shell.test.tsx` (`analisarCaminho("/jornada/trilha")` devolve plano vazio)
- [ ] Ver as falhas, implementar, ver passar
- [ ] Em `smoke-stack.sh`: `/jornada` sem sessão devolve `307 $BASE/entrar` e é atendido na porta 3000
- [ ] Verificação completa e commit `feat: boas-vindas e trilha no app com servidor`

### Tarefa 7: mapa das 11 fases (#114)

**Arquivos**
- Mover: `src/app/jornada/page.demo.tsx` para `page.tsx`
- Alterar: `src/features/jornada/components/TelaMapa.tsx`
- Testar: `src/features/jornada/__tests__/mapa.test.tsx`

**Consome:** `useJornada()`, `FASES`, `TRILHAS`.

- [ ] Testes: 11 fases na ordem de `FASES`; no app, as fases 2, 3, 4, 10 e 11 levam a `/planos`, e no protótipo, à tela do plano de teste; sem perfil leva às boas-vindas e sem trilha, à trilha; com a leitura em 503, mostra o erro e não chama `replace`; "Editar perfil" e "Trocar trilha" com os destinos certos; nenhuma fase com `aria-current` nem texto "concluída", "atual" ou "bloqueada"
- [ ] Ver a falha, trocar a leitura da store por `useJornada()` e `abrirFase`, ver passar
- [ ] Conferir grade no desktop e linha vertical em 360 px
- [ ] Verificação completa e commit `feat: mapa das 11 fases no app com servidor`

### Tarefa 8: Meus documentos (#115)

**Arquivos**
- Alterar: `src/app/(dashboard)/planos/page.tsx`, `src/features/plano/ListaPlanos.tsx`, `src/components/layout/AppShell.tsx`, `src/components/layout/Topbar.tsx`
- Testar: `src/features/plano/__tests__/lista-planos.test.tsx` (novo), `src/components/layout/__tests__/shell.test.tsx`

**Decisões**
- Sem `planId`, `AppShell` mostra, no app, `BarraJornada` com `atual="documentos"`, o conteúdo em `<main className={CORPO_TELA}>` e `Footer`. O ramo sem etapas de `Topbar` deixa de ter uso e sai.
- `ListaPlanos`: `h1` "Meus documentos" e `h2` "Plano de Negócios", com a ação "Novo plano". Lista vazia: "Seu primeiro documento é o Plano de Negócios. Vamos começar?", com a ação "Começar". Sem o Ivo nesta tela.
- O título da aba é "Meus documentos · Jornada Hard" nos dois modos. O endereço continua `/planos`, sem exigir perfil nem trilha.

- [ ] Testes: título, seção e lista; estado vazio cria o plano; falha ao listar e ao criar com a mensagem atual; sessão expirada com pendências mostra `AvisoPendencias`; "Documento de Requisitos", "Levantamento Técnico" e "Lista de Compras" ausentes; a barra tem "Jornada" e "Meus documentos", este com `aria-current="page"`, além de tema e "Sair"; nenhum pedido a `/api/jornada`
- [ ] Ver a falha, implementar, ver passar, com `telas-jornada.test.tsx` inalterado
- [ ] Verificação completa e commit `feat: Meus documentos no app com servidor`

### Tarefa 9: destino depois da entrada (#116)

**Arquivos**
- Alterar: `backend/src/criarce/login/rotas.py`, `src/features/plano/cliente-planos.ts`, `src/features/entrada/components/EntrarComEmail.tsx`, `docs/operacao.md`, `.env.example`
- Testar: `backend/tests/login/test_rotas.py`, `src/features/entrada/__tests__/entrar-com-email.test.tsx`

**Decisões**
- Retorno do Google: `f"{origem_do_app(login.app_url)}/jornada"`. `/auth/google` com o login desativado: `/jornada`.
- `irParaPlanos` passa a `irParaJornada`, ainda com navegação de página inteira. Com edições pendentes, o retorno ao plano continua.
- `APP_FRONTEND_URL` mantém o exemplo atual. A descrição passa a dizer que só a origem é usada.

- [ ] Testes: com `APP_FRONTEND_URL` terminada em `/planos`, o destino é `/jornada` na mesma origem, em `http://localhost:3000` e em `https`; os erros continuam em `/entrar?erro=`; login por e-mail navega para `/jornada`; com pendências, volta ao plano
- [ ] Ver a falha, implementar, ver passar
- [ ] Verificação completa e commit `feat: a entrada leva à jornada`

### Tarefa 10: validação e documentação (#117)

**Arquivos**
- Alterar: `scripts/smoke-stack.sh`, `README.md`, `docs/operacao.md`, `docs/design-system/README.md`, `docs/design-system/01-blueprint.md`, seções 12 e 13 da especificação, `docs/imagens/prototipo/`
- Criar: `docs/fases/fase-10-jornada-hard.md`, com a linha correspondente em `docs/fases/README.md`

- [ ] Registrar a decisão de #111. Se o texto de finalidade mudar: design system, `TelaBoasVindas` e testes, nessa ordem
- [ ] Ampliar `smoke-stack.sh`: `GET /api/jornada` sem sessão devolve 401; `PUT` e `GET` com Bearer devolvem a mesma trilha
- [ ] Percorrer os sete critérios da seção 11 em uma stack de teste separada, com contas fictícias. A stack do usuário só é atualizada com o pedido dele
- [ ] Percorrer o protótipo com Marina, Caio e Helena, inclusive "Recomeçar", e confirmar na rede que nenhum pedido sai para `/api` ou `/auth`
- [ ] Conferir teclado, leitor de tela, os dois temas, movimento reduzido e as quatro larguras. O Ivo não aparece na área da mentora, em erros nem no PDF
- [ ] Atualizar a situação dos componentes no design system e os documentos listados
- [ ] Verificação completa, revisão independente do conjunto e commit `docs: validação da primeira entrega da Jornada Hard`
