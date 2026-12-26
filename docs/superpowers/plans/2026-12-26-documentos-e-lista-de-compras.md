# Novos documentos e Lista de Compras: plano de implementação

> **Para agentes:** executar com superpowers:subagent-driven-development ou superpowers:executing-plans, uma tarefa por vez. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** permitir que a startup preencha, envie e exporte o Documento de Requisitos e o Levantamento Técnico, e que o mentor monte, com preços pesquisados pela IA, a Lista de Compras que ela recebe.

**Arquitetura:** os dois documentos usam as tabelas cifradas do plano, com o tipo como parâmetro. O ciclo de envio e parecer da entrega 3 passa a atender os três tipos. A Lista de Compras é uma tabela só de inclusão, em que cada alteração grava a lista completa: a atual é a última versão, e o envio é uma versão marcada. A pesquisa de preços produz dois JSON validados. A IA prepara a busca e aponta posições, e o servidor copia preço, loja e link da resposta do Serper.

**Stack:** Next 16.5.3, React 19, Tailwind 4, TanStack Query, zustand, zod 4; FastAPI, asyncpg, httpx, openai, Pydantic 2, PostgreSQL 17. Nenhuma dependência nova.

**Especificação:** [`2026-12-26-documentos-e-lista-de-compras.md`](../specs/2026-12-26-documentos-e-lista-de-compras.md), aprovada em 26/12/2026. **Design system:** [`docs/design-system/`](../../design-system/README.md), já atualizado. **Tickets:** fase 13, [#147](https://github.com/ayslans/criarce-plano-de-negocios/issues/147) a [#154](https://github.com/ayslans/criarce-plano-de-negocios/issues/154) e [#162](https://github.com/ayslans/criarce-plano-de-negocios/issues/162), mais um ticket novo para a pesquisa de preços, a criar com autorização do usuário. Os textos de cada tela estão no README do componente, em `docs/design-system/components/`, e são usados sem alteração. Este plano registra o que falta decidir.

## Restrições globais

- Antes de cada tarefa, aplicar a skill `alinhar-design-system`. Ler o guia pertinente em `node_modules/next/dist/docs/` antes de escrever rota, layout ou proxy.
- TypeScript `strict`, sem `any`. Python com `mypy --strict`. Retornos antecipados, funções curtas, ternário em linha única e nunca aninhado.
- Textos em português do Brasil, sem travessão. "IA", nunca "AI". Exemplos e testes só com dados fictícios.
- Contraste WCAG AA, foco visível, alvos de 44 px, uso completo por teclado, dois temas, sem rolagem horizontal em 360, 768, 1024 e 1440 px.
- Texto de documento, item, oferta, nome e e-mail nunca vão para log, auditoria, fila ou mensagem de erro. Da IA e do Serper, só o nome do erro e o status.
- Uma operação não pede a segunda conexão enquanto segura a primeira. Nenhuma chamada à OpenAI, ao Serper ou ao Resend ocorre com conexão presa.
- Recusa de estado: 409 com `{"erro", "motivo"}`, por `Conflito`. Permissão: 403. Tipo de documento desconhecido: 404. Mentor sem vínculo: 403, "Sua conta não tem acesso a esta startup."
- Testes simulam a OpenAI, o Serper e o Resend. O protótipo do GitHub Pages não faz pedidos à API.
- Chaves só por variável de ambiente. Nenhum teste, documento ou ticket traz uma chave real.
- Migrações só com acréscimos, em `_journal.json` com `when` crescente: `0019` 1798848000000 e `0020` 1798934400000. `test_migrar.py` passa a conferir 20 e, depois, 21.
- Ordem das travas de `seguranca/conta.py`: a linha do documento ocupa a posição da linha do plano. A escrita da lista trava o vínculo ativo com `FOR UPDATE`, que já é a trava única por equipe do envio.

## Pontos de atenção na revisão

1. A resposta de uma gravação se perde, e a pessoa continua a digitar: o próximo texto não vira um conflito com ela mesma (tarefa 3).
2. A pessoa cola um texto maior que 10.000 caracteres: ele continua inteiro na tela, com a explicação, e nunca é cortado em silêncio (tarefa 3).
3. A equipe cria um Documento de Requisitos entre a leitura do convite e o aceite: a pessoa é avisada antes de o dela ficar guardado (tarefa 4).
4. O código de um componente se parece com um CNPJ, como `MAX31855KASA01`: a ocultação de dados não estraga a busca (tarefa 10).
5. O mentor edita um item enquanto a pesquisa de outro está em andamento: as duas alterações são gravadas, sem aviso de versão antiga (tarefa 12).

## Ordem e entregas

| PR | Ramo | Tarefas | Tickets |
|---|---|---|---|
| 1. Guardar e preencher | `feat/entrega-4-documentos` | 1 a 4 | #147, #148 |
| 2. IA, avaliação e PDF | `feat/entrega-4-avaliacao` | 5 a 8 | #149 a #151 |
| 3. Dica do Ivo no plano | `feat/entrega-4-dica` | 9 | #162 |
| 4. Lista de Compras | `feat/entrega-4-lista` | 10 a 15 | #152 a #154 e o ticket novo |

As tarefas seguem a ordem numérica. A `main` funciona ao fim de cada parte. **A tarefa 10 termina com uma parada:** o usuário executa o teste com as chaves reais, e o resultado confirma ou muda as tarefas 12 a 14. A tarefa 11 não depende dele.

**Verificação completa**, ao fim de cada tarefa:

```powershell
npm run lint; npm run typecheck; npm run build
npx vitest run --shard="1/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
npx vitest run --shard="2/2" --maxWorkers=2 --exclude ".claude/**" --exclude "node_modules/**"
npx tsx scripts/gerar-paridade.ts; npx tsx scripts/gerar-catalogo-ia.ts; git diff --exit-code backend
```

Nas tarefas de tela, também o build com `GITHUB_PAGES=1`. Nas de servidor, em `backend/`: `uv run pytest`, `uv run ruff check` e `uv run mypy --strict src`, com o Postgres de testes em `127.0.0.1:55432`. Cada tarefa segue o ciclo: teste, falha observada, implementação, sucesso, verificação completa e commit.

---

## Parte 1: guardar e preencher

### Tarefa 1: os dois documentos no servidor (#147)

**Arquivos**
- Criar: `backend/src/criarce/documentos/guarda.py`, `documentos/textos.py`, `backend/tests/test_textos.py`, `backend/tests/paridade/textos.json` (gerado), `src/features/documentos/textos.ts`
- Alterar: `planos/repositorio.py`, `documentos/{rotas,repositorio}.py`, `jornada/avanco.py`, `mentor/rotas.py`, `scripts/gerar-paridade.ts`, `README.md` (endpoints)
- Testar: `test_repositorio.py`, `test_paridade.py`, `test_isolamento.py`

**Produz**

```python
# documentos/guarda.py: o que independe do tipo sai de planos/repositorio.py, sem mudar de comportamento
@dataclass(frozen=True)
class Documento:                       # ganha `tipo`; o restante é o atual
    tipo: str; entity_id: UUID; versao: int; conteudo: dict[str, Any]
async def tem_ativo(con: Conexao, account_hash: str, tipo: str) -> bool        # substitui tem_plano_ativo
async def ler_ativos(con: Conexao, conta: Conta, tipo: str) -> list[Documento]
async def gravar(con: Conexao, conta: Conta, tipo: str, natural: str, conteudo: dict[str, Any], status: int, motivo_remocao: str | None = None) -> Efeito

# documentos/textos.py
type TipoDeTexto = Literal["requisitos", "levantamento"]
SECOES: dict[TipoDeTexto, tuple[str, ...]]
@dataclass(frozen=True)
class TextoLido:
    entity_id: UUID; versao: int; secoes: dict[str, str]; atualizado_em: str
async def ler_texto(con: Conexao, conta: Conta, chaves: Chaves, tipo: TipoDeTexto, *, travar: bool = False) -> TextoLido | None
async def salvar_secao(pool: Pool, chaves: Chaves, acesso: Acesso | None, tipo: TipoDeTexto, secao: str, texto: str, base: tuple[UUID, int] | None, chave: str) -> TextoLido
def faltas(secoes: Mapping[str, str], tipo: TipoDeTexto) -> list[str]          # seções vazias ou só com espaços
```

```
GET   /api/documentos/{tipo}                  -> { tipo, versao: string|null, atualizadoEm: string|null, secoes: { [secao]: string } }
PATCH /api/documentos/{tipo}/secoes/{secao}   { "texto": string, "base": "<documento>.<número>"|null } -> 200, com a leitura acima
```

**Decisões**
- Seções, na ordem do protótipo. `requisitos`: `objetivos`, `requisitos`, `entregas`, `escopoNegativo`, `tarefas`, `aprovacao`. `levantamento`: `contexto`, `abordagens`, `dados`, `sugestoes`, `pontosDeAtencao`, `pesquisar`. `GET` devolve as seis, vazias quando o documento não existe.
- Conteúdo cifrado: `{"secoes": {...}, "atualizadoEm": iso}`. A chave natural é `natural_key_hash(chaves, tipo, "unico")`: o índice `uq_entity_active_natural_key` garante um ativo por conta e tipo.
- Dois primeiros salvamentos ao mesmo tempo violam esse índice em um dos pedidos, que é repetido uma vez e encontra o documento.
- **Base.** A gravação vale se a seção atual é igual ao texto recebido ou ao da versão de `base`. Base nula equivale a seção vazia. Fora disso: `secao_alterada`. Se o texto recebido já é o atual, nenhuma versão é criada.
- Base de outro documento: se for o original que esta pessoa trouxe na participação atual, a versão é lida na conta pessoal, porque a cópia mantém a contagem. Se for de uma equipe que ela deixou, `fora_da_equipe`. Nos demais casos, `outro_documento`. A consulta de `_conferir_saida` vira `da_equipe_deixada(con, conta, chaves, entity_id) -> bool`, usada pelos dois repositórios.
- A pausa vem antes da comparação, com `exigir_editavel`, como no plano.
- Limite de 10.000 unidades UTF-16, a contagem do JavaScript: `len(texto.encode("utf-16-le", "surrogatepass")) // 2`. Acima dele, 400 com `campo` e "Use até 10.000 caracteres nesta seção." `textos.ts` exporta `textoSchema` e `MAX_TEXTO`.
- `GET /api/documentos` passa a trazer os três. Nos novos, `planoId` é sempre nulo. Envio, pareceres e área do mentor seguem só com `plano` até a tarefa 6: a tupla `TIPOS` continua a valer para eles, e `DA_STARTUP` traz os três.

- [ ] Mover o código comum para `guarda.py`, com a suíte atual verde e nenhum teste alterado além do nome importado. Commit `refactor: guarda de documentos por tipo`
- [ ] Paridade: vazio, só espaços, 10.000 e 10.001 caracteres, e 5.000 e 5.001 emojis, com o mesmo resultado nos dois lados
- [ ] Rotas: leitura sem documento; primeira seção cria e devolve `versao` com final `.1`; segunda seção com base nula é aceita; repetição da chave não cria versão; seção e tipo desconhecidos respondem 404; sem `Idempotency-Key`, 400; mentor e CriarCE, 403
- [ ] `test_mesma_secao_com_base_antiga` (`secao_alterada`, texto do colega intacto) e `test_primeira_gravacao_simultanea` (dois 200, um documento, as duas seções presentes)
- [ ] `test_isolamento.py`: uma conta não lê o documento da outra, e o envelope não abre com o contexto de outro tipo
- [ ] Implementar, verificar e fazer o commit `feat: documentos de requisitos e levantamento na API`

### Tarefa 2: documentos na entrada e na saída da equipe (#147)

**Arquivos**
- Criar: `backend/migracoes/0019_equipe_guardados.sql`
- Alterar: `equipes/passagem.py`, `equipes/repositorio.py`, `convites/rotas.py` e o módulo que monta a consulta do convite, `operacao/desfazer_equipe.py`
- Testar: `test_passagem.py`, `test_rotas_equipe.py`, `test_convites.py`, `test_migrar.py`, `test_isolamento.py`

**Decisões**
- `equipe_guardados (participacao_id, entity_id)`, com chave primária nas duas colunas, referências iguais às de `equipe_passagens` e só SELECT e INSERT para `criarce_app`.
- `levar_documentos` percorre os três tipos. O documento de um tipo que a equipe já tem é arquivado e registrado em `equipe_guardados`, sem cópia.
- `devolver_originais` reativa os de `equipe_passagens` e os de `equipe_guardados` daquela participação.
- `repartir_documentos`: quem trouxe e está presente recebe o texto atual. O restante vai para a representante. Se ela já tem um ativo daquele tipo, o texto da equipe entra como nova versão do documento dela, e o anterior permanece em `entity_versions`.
- `POST /api/convites/consultar`, no convite de equipe, passa a trazer `documentos: [{ id, nome, tipo }]` e `repetidos: TipoDeTexto[]`, os tipos que a pessoa e a equipe já têm. Só a existência é consultada, e só para quem pode aceitar o convite.

- [ ] Entrada: sem documento na equipe, ele é levado; com documento, fica guardado, o da equipe não muda, e `equipe_passagens` não ganha linha
- [ ] Saída e encerramento: o levado e o guardado voltam como estavam na entrada, e o da equipe permanece
- [ ] Desfazer, em tabela: nascido na equipe; trazido pela representante; trazido por colega presente; trazido por quem já saiu; representante com um guardado (texto da equipe na versão atual, o antigo na anterior)
- [ ] `test_entrar_sair_e_entrar_de_novo`: o mesmo documento guardado em duas participações, sem erro de chave
- [ ] `test_dois_convidados_com_documento`: aceites simultâneos deixam um documento na equipe e um guardado
- [ ] Implementar, verificar e fazer o commit `feat: documentos repetidos na equipe`

### Tarefa 3: preenchimento com orientação e salvamento (#148)

**Arquivos**
- Criar: `src/features/documentos/{secoes.ts,cliente-textos.ts}`, `src/stores/useTextosStore.ts`, `src/features/documentos/components/{TelaPreenchimento,PreenchimentoDaApi,AvisoConflitoTexto}.tsx`, `src/features/prototipo/components/PreenchimentoDoPrototipo.tsx`, `src/components/shared/DicaDoIvo.tsx`, `src/features/documentos/__tests__/preenchimento.test.tsx`
- Remover: `src/features/prototipo/secoes-documentos.ts` (`oQueFalta` vai para `prototipo/startups.ts`), `prototipo/components/TelaPreenchimento.tsx`
- Alterar: `src/app/documentos/[tipo]/page.demo.tsx`, que passa a `page.tsx`, `src/features/plano/hooks.ts`, `src/features/plano/useSessaoExpirada.ts`, `src/components/providers.tsx`, `src/features/plano/components/AvisoTextoNaoSalvo.tsx`
- Testar: `orientacoes.test.tsx`, `shell.test.tsx`, `prototipo/__tests__/documentos.test.tsx`

**Produz**

```ts
// secoes.ts: textos da seção 15 da especificação. `exemploIa` serve só ao protótipo
export type TipoDeTexto = "requisitos" | "levantamento"
export type SecaoDocumento = { campo: string; titulo: string; orientacao: Orientacao; exemploIa: string }
export const SECOES: Record<TipoDeTexto, readonly SecaoDocumento[]>
// useTextosStore.ts, por `${tipo}/${campo}`
type EmEdicao = { salvo: string; atual: string; base: string | null; estado: EstadoSalvamento; conflito?: { motivo: ConflitoError["motivo"]; meu?: string } }
export const textosPorSalvar: () => { tipo: TipoDeTexto; campo: string }[]
export const salvarTextos: (queryClient: QueryClient) => Promise<void>
```

```tsx
type Props = {
  tipo: TipoDeTexto; situacao: Situacao; prazo: string | null
  valores: Record<string, string>; mudar: (campo: string, valor: string) => void; aoSair: (campo: string) => void
  salvamento: ReactNode; avisos?: ReactNode; sugerir?: (secao: SecaoDocumento) => ReactNode; acoes: ReactNode
}
export function TelaPreenchimento(props: Props)
export function DicaDoIvo(props: { finalidade: string; comIa: boolean })
```

**Decisões**
- `Orientacao` tem um só item: `{ finalidade, itens: [{ campo: titulo, como, exemplo }] }`, no formato de `BotaoOrientacao`.
- **Uma gravação por seção de cada vez.** Texto, base e chave de um envio ficam guardados até uma resposta definitiva. Sem resposta, o mesmo envio é repetido com a mesma chave, e só depois sai o texto mais novo, com a versão recebida. Isso dispensa o `Plano-Pendentes` do plano.
- Salvamento 800 ms depois da última tecla (`ATRASO_AUTOSAVE_MS`), ao sair do campo e, com `keepalive`, ao ocultar ou fechar a aba.
- Acima do limite, o texto fica na tela, sem `maxLength`, com "Use até 10.000 caracteres nesta seção." e a contagem atual. O estado é "Não salvo", e a gravação anterior permanece.
- A leitura é refeita ao voltar à aba e só entra nas seções salvas e sem foco.
- `salvarPendentes` chama também `salvarTextos`. Com isso, sair, criar equipe, aceitar convite e enviar já esperam por eles. `useSessaoExpirada`, o aviso de fechar a aba e `AvisoTextoNaoSalvo` consideram os textos, com o nome do documento e o link "Abrir o documento".
- `AvisoConflitoTexto` usa os textos da tabela "Aviso de seção alterada", da TelaEquipe, com "Este documento" no lugar de "Este plano". Durante a pausa, mostra "O que você escreveu e não entrou no envio", com "Copiar texto".
- A dica fica no fim da primeira seção sem resposta. No app com servidor, a escolha é refeita só em `aoSair`. O texto é a finalidade, seguida de "Se preferir, peça uma sugestão da IA e revise antes de aplicar." ou, sem a IA, de "O ícone (i) traz um exemplo." Nesta tarefa, o servidor usa a segunda forma.
- `acoes`, na parte 1: "Voltar". O protótipo mantém "Enviar ao mentor".

- [ ] `orientacoes.test.tsx`: as 12 seções têm finalidade, como e exemplo iguais aos da especificação
- [ ] `test: resposta perdida`: o envio A falha na rede depois de gravado, a pessoa digita B, e o cliente repete A com a mesma chave e envia B com a versão nova, sem conflito
- [ ] `test: texto colado acima do limite`: 12.000 caracteres continuam no campo, com o aviso, sem pedido; reduzir a 10.000 grava
- [ ] Conflito com colega nas duas escolhas; sessão expirada e falha de rede mantêm o texto; sair com texto não salvo pede confirmação; pausa com `readonly`
- [ ] Dica: uma por tela; muda só ao sair do campo; ausente com tudo respondido, na pausa e na impressão
- [ ] Implementar, conferir com duas contas fictícias no navegador, verificar e fazer o commit `feat: preenchimento dos dois documentos`

### Tarefa 4: Meus documentos e avisos da equipe (#148)

**Arquivos**
- Alterar: `src/features/documentos/{tipos.ts,situacao.ts}`, `components/{DocumentosDaApi,TelaDocumentos}.tsx`, `src/features/convite/{cliente-convite.ts,components/TelaConvite.tsx}`, `src/features/equipe/{tipos.ts,components/EquipeDaApi.tsx}`, `prototipo/components/EquipeDoPrototipo.tsx`
- Testar: `documentos.test.tsx`, `convite.test.tsx`, `equipe.test.tsx`

**Decisões**
- `DocumentoDaJornada.tipo` passa a `TipoDocumento`. `DocumentoNaTela` ganha `podeEnviar`, falso nos dois novos documentos até a tarefa 7, o que retira a ação "Enviar ao mentor".
- "Começar" e "Continuar" levam a `/documentos/{tipo}`. Uma falha na leitura dos planos não esconde os outros dois cartões.
- O aceite do convite mostra, para cada tipo em `repetidos`, "A equipe já tem um Documento de Requisitos. O seu fica guardado na sua conta e volta se você sair. Copie dele o que quiser aproveitar.", com o nome do tipo. O documento repetido sai da lista dos que os colegas passam a ver.
- A nova consulta que já ocorre antes do aceite compara também `repetidos`. Se algo mudou, a mensagem atual aparece, "Os seus documentos mudaram. Confira a lista antes de aceitar.", e nada é aceito.

- [ ] Três cartões em cada situação; fala do Ivo por prioridade entre os três; os dois novos sem "Enviar ao mentor"
- [ ] `test: a equipe criou o documento depois da consulta`: o aceite não é enviado, e a tela passa a mostrar o aviso de documento repetido
- [ ] "Criar equipe" lista os documentos por tipo
- [ ] Implementar, percorrer entrada e saída com duas contas fictícias, verificar, fazer o commit `feat: três documentos em Meus documentos` e encerrar a parte 1 com a revisão do ramo

---

## Parte 2: IA, avaliação e PDF

### Tarefa 5: sugestão da IA nos dois documentos (#149)

**Arquivos**
- Criar: `src/features/assistente/components/{DialogoAssistente,AssistenteDocumento}.tsx`
- Alterar: `ia/{rotas,contexto,sugestoes}.py`, `ia/catalogo.json` (gerado), `scripts/gerar-catalogo-ia.ts`, `src/features/assistente/{blocos.ts,cliente.ts}`, `components/AssistenteSecao.tsx`, `PreenchimentoDaApi.tsx`, `README.md`
- Testar: `tests/ia/{test_contexto,test_rotas,test_sugestoes}.py`, `assistente.test.tsx`, `assistente-blocos.test.ts`

**Produz**

```python
# ia/contexto.py
def montar_pedido_do_documento(tipo: TipoDeTexto, secao: str, texto: str, sumario: Sumario) -> PedidoSugestao | None
# planos/repositorio.py: o plano da jornada ou, antes do primeiro envio, o alterado por último
async def ler_sumario(con: Conexao, conta: Conta) -> Sumario | None
```

```
POST /api/documentos/{tipo}/sugestoes  { "secao": string, "texto": string } -> { campos: [{ id, valores }], fontes }
```

**Decisões**
- `catalogo.json` ganha `documentos: { [tipo]: { [secao]: Bloco } }`, gerado de `SECOES`, com um campo por seção. A orientação enviada é "como", sem o exemplo, como no plano.
- `VERSAO_CONSENTIMENTO` passa a 2. Texto da startup: o atual, com "o que você já escreveu na seção em que pedir a sugestão, no Plano de Negócios, no Documento de Requisitos ou no Levantamento Técnico". Esse texto entra primeiro no README da TelaPreenchimento, no design system. Quem aceitou a versão 1 decide de novo.
- `PedidoSugestao` ganha `documento` ("um plano de negócios", "um documento de requisitos", "um levantamento técnico") e `maximo`, em caracteres: 1.500 no plano e 4.000 nos dois documentos. O início do prompt usa `documento`. Nos dois documentos, o pedido permite até dez frases, com quebras de linha. O texto atual vai inteiro, até 10.000 caracteres.
- "Tarefas" e "Aprovação" acrescentam no diálogo: "Prefira funções a nomes de pessoas."
- Sem resumo do negócio: 422, "Escreva primeiro o Resumo do negócio, no Plano de Negócios."
- `DialogoAssistente` recebe `{ titulo, campos, lerAtuais, pedir, aplicar, observacao? }`. `AssistenteSecao` e `AssistenteDocumento` são as duas formas de usá-lo. A proposta que substitui um texto existente continua desmarcada até a pessoa escolher.
- `DicaDoIvo` recebe `comIa` conforme `GET /api/assistente`.

- [ ] O pedido capturado traz só seção, resumo e setor, com e-mail e telefone ocultados; nenhuma outra seção nem documento
- [ ] `ler_sumario`: plano da jornada depois do envio; o mais recente antes dele; `None` sem plano
- [ ] Consentimento da versão 1 não vale; limite de 20 por hora comum ao plano; 403, 422, 429 e 502 com a mensagem na tela e o texto intacto
- [ ] Texto atual de 9.000 caracteres chega inteiro ao pedido, e a proposta aparece desmarcada, com o texto atual à vista
- [ ] Implementar, verificar e fazer o commit `feat: sugestão da IA nos dois documentos`

### Tarefa 6: envio, parecer e avanço no servidor (#150)

**Arquivos**
- Alterar: `documentos/{repositorio,rotas,pareceres,avisos}.py`, `mentor/rotas.py`, `jornada/avanco.py`, `README.md`
- Testar: `test_documentos.py`, `test_rotas_mentor.py`, `test_avisos.py`, `test_avanco.py`

**Produz**

```python
# documentos/pareceres.py
async def ler_enviado(con: Conexao, conta: Conta, tipo: str) -> dict[str, object] | None   # Plano serializado ou { "secoes", "atualizadoEm" }
# jornada/avanco.py
@dataclass(frozen=True)
class DocumentoNoAvanco:
    tipo: str; situacao: Situacao; prazo: date | None
def proximo_passo(documentos: Sequence[DocumentoNoAvanco], concluidas: Collection[int]) -> Proximo | None
```

```
POST /api/documentos/{tipo}/envio   { "planoId"?: string, "versao": string }
Proximo = { tipo, fase: number|null, documento: "plano"|"requisitos"|"levantamento"|null, prazo: string|null }
```

**Decisões**
- `TIPOS` passa a ter os três, e `DA_STARTUP` sai. `planoId` é obrigatório no plano e recusado nos outros dois, com 400.
- `_enviar` separa o que depende do tipo em uma função: ler e travar o documento, e listar pendências. Impedimentos, ciclo, versão e registro são os mesmos. Mensagens dos novos: "Um colega atualizou o documento. Confira o texto e envie de novo.", "O documento ainda tem seções a preencher." e, sem documento, 404.
- `_NOMES`, hoje em `avisos.py` e `avanco.py`, vira uma só constante em `documentos/ciclo.py`, com os três nomes.
- Próximo passo, na ordem da seção 5.2: ajustes pelo prazo mais próximo; em preenchimento; não iniciado; fase aberta do CriarCE. Empates seguem plano, requisitos, levantamento. `fase` é 2, 5 ou nula.
- `ler_avanco` conclui a fase 5 pelo aceite de `requisitos`. O levantamento não altera fases nem selos.

- [ ] O percurso da tarefa 5 da entrega 3 (enviar, ajustes, corrigir prazo, reenviar, aceitar, reabrir) parametrizado para os três tipos
- [ ] `test_tres_documentos_independentes`: a pausa de um não afeta a edição dos outros
- [ ] `proximo_passo` em tabela: dois ajustes com prazos diferentes, empate, levantamento como próximo (`fase` nula) e tudo em avaliação
- [ ] Aceite de requisitos conclui a fase 5 e dá o selo; reabrir retira; aceite do levantamento não muda nada
- [ ] O papel do mentor lê só a versão enviada de cada tipo, e o e-mail traz o nome certo do documento
- [ ] Implementar, verificar e fazer o commit `feat: envio e parecer dos três documentos`

### Tarefa 7: envio, avaliação e mapa nas telas (#150)

**Arquivos**
- Criar: `src/features/documentos/components/TextoEnviado.tsx`
- Alterar: `documentos/components/{EnvioDaApi,ParecerDaApi,TelaDocumentos}.tsx`, `documentos/{cliente-documentos,situacao}.ts`, `mentor/{cliente-mentor.ts,components/{AvaliarDaApi,TelaStartupsMentor}.tsx}`, `src/app/documentos/[tipo]/{enviar,parecer}/page.tsx`, `src/app/mentor/[startup]/[tipo]/page.tsx`, `jornada/{avanco.ts,fases.ts,components/TelaMapa.tsx}`, `prototipo/components/AvaliarDoPrototipo.tsx`
- Testar: `envio`, `parecer`, `avaliar`, `startups`, `mapa`, `avanco`, `telas-jornada`

**Decisões**
- `TextoEnviado({ tipo, secoes })` serve ao app e ao protótipo: título de seção e texto com `whitespace-pre-line`. `DocumentoDoMentor.conteudo` passa a `BusinessPlan | TextoDoDocumento | null`, decidido por `tipo`.
- `EnvioDaApi`, nos dois documentos, salva os textos pendentes, relê e envia a versão lida. O que falta leva a `/documentos/{tipo}#{campo}`.
- `generateStaticParams` passa a gerar os três tipos também no servidor, com `dynamicParams = false`.
- `podeEnviar` sai de `DocumentoNaTela`. A fase 5 do mapa ganha "Abrir Documento de Requisitos". Sem fase, o próximo passo traz só o nome do documento.
- `calcularAvanco` recebe os três documentos do protótipo e segue a tabela da tarefa 6.

- [ ] Envio, pausa e parecer dos dois documentos, com os textos de cada README; seções vazias com link que leva o foco ao campo
- [ ] Avaliação com `<b>` no texto aparece como foi escrita; startups com três situações por cartão
- [ ] Mapa: fase 5 com a ação, próximo passo do levantamento sem fase, prazo mais próximo entre dois ajustes
- [ ] Implementar, percorrer com startup e mentor fictícios, verificar e fazer o commit `feat: avaliação dos dois documentos nas telas`

### Tarefa 8: PDF dos dois documentos (#151)

**Arquivos**
- Criar: `src/features/documentos/components/{RelatorioDocumento,RelatorioDaApi}.tsx`, `src/features/prototipo/components/RelatorioDoPrototipo.tsx`, `src/app/documentos/[tipo]/relatorio/page.tsx`, `src/features/documentos/__tests__/relatorio-documento.test.tsx`
- Alterar: `src/features/plano/components/CapaRelatorio.tsx`, `src/app/globals.css`, `TelaPreenchimento.tsx`, `TelaDocumentos.tsx`
- Testar: `relatorio.test.tsx`, `src/app/globals.css` por impressão no navegador

**Decisões**
- `CapaRelatorio` passa a receber `{ rotulo, nome, linha?, atualizadoEm, frase?, Titulo }`. O plano informa os valores atuais, e o seu PDF não muda. A frase "Seu plano que impulsiona o Ceará" fica só no plano.
- O rodapé usa páginas nomeadas: `@page requisitos` e `@page levantamento`, com o mesmo formato e outro texto, aplicadas por `page:` no contêiner. A regra `@page` atual continua a valer para o plano.
- O nome da startup vem do perfil da jornada. Sem documento, a página leva ao preenchimento.
- "Gerar PDF" aparece em qualquer situação, no fim do preenchimento, na tela do parecer e em "Abrir", durante a avaliação. A ação salva o que falta antes de imprimir.
- Seção vazia: "Não preenchido". A lista do que falta tem `print:hidden`.

- [ ] Testes: capa, títulos numerados, quebras de linha, "Não preenchido", sem Ivo, faltas só na tela; o teste do plano continua sem mudança
- [ ] Imprimir em PDF, nos dois temas, os dois documentos com 10.000 caracteres por seção e o plano: rodapés, numeração e nenhum texto cortado
- [ ] Implementar, verificar, fazer o commit `feat: PDF dos dois documentos` e encerrar a parte 2 com a revisão do ramo

---

## Parte 3: dica do Ivo no plano

### Tarefa 9: uma dica em cada tela do plano (#162)

**Arquivos**
- Criar: `src/features/plano/dicas.ts`, `src/features/plano/__tests__/dicas.test.tsx`
- Alterar: `src/components/shared/{CartaoSecao.tsx,TelaFormulario.tsx,contexto-rascunho.ts}`, `src/features/plano/progresso.ts`

**Produz**

```ts
export type SecaoDaTela = { orientacao: Orientacao; bloco?: BlocoId; partes: (plano: BusinessPlan) => unknown[] }
export const SECOES_DA_TELA: Record<string, readonly SecaoDaTela[]>          // as 13 telas de PARTES_DA_TELA, na ordem da tela
export function dicaDaTela(slug: string, plano: BusinessPlan): SecaoDaTela | null
```

**Decisões**
- Uma seção está sem resposta quando `partes` é igual ao do plano novo, com `iguais`, que passa a ser exportada. Seções só de leitura, como resumos e gráficos, não entram.
- As 13 telas usam `TelaFormulario`, e nenhuma outra o usa. Ele obtém o slug do endereço (`usePathname`, sem `/planos/{id}/`), calcula a dica a partir da store, que só muda quando a pessoa sai do campo, e a oferece por contexto. `CartaoSecao` mostra `DicaDoIvo` no fim quando a sua `orientacao` é a da dica: nenhum dos cartões precisa mudar.
- `comIa` é verdadeiro quando a seção tem `bloco` e a IA está disponível. No protótipo, é sempre falso.
- A dica não tem `role="status"` e tem `print:hidden`. Não aparece com `useSomenteLeitura`.

- [ ] `SECOES_DA_TELA` cobre exatamente as telas de `PARTES_DA_TELA`, e a união das partes de cada tela cobre o que ela edita
- [ ] Para cada uma das 13 telas: plano novo mostra uma dica, na primeira seção; plano completo não mostra nenhuma
- [ ] Digitar não move a dica; sair do campo move; o foco permanece onde estava
- [ ] Sem dica na pausa, no DRE e no relatório; final com e sem a IA
- [ ] Implementar, conferir em 360 px e por teclado, verificar, fazer o commit `feat: dica do Ivo nas telas do plano` e encerrar a parte 3 com a revisão do ramo

---

## Parte 4: Lista de Compras

### Tarefa 10: os dois JSON e o teste com as chaves reais (ticket novo)

**Arquivos**
- Criar: `backend/src/criarce/lista/{__init__,pedido,serper,pesquisa}.py`, `operacao/testar_precos.py`, `backend/tests/lista/{test_pedido,test_serper,test_pesquisa}.py`
- Alterar: `config.py`, `ia/mascarar.py`, `operacao/__main__.py`, `.env.example`, `docker-compose.yml`, `docs/operacao.md`, `.gitignore`

**Produz**

```python
# config.py
serper_api_key: str | None        # em ConfigIa: sem a chave da OpenAI, a do Serper não tem uso

# lista/pedido.py: `extra="forbid"` em todos
class Informado(BaseModel):  item: str; quantidade: int; especificacoes: str; referencia: str
class Busca(BaseModel):      categoria: str; atributos: list[str]; consultas: list[str]; excluir: list[str]
class PedidoDePesquisa(BaseModel): versaoSchema: Literal[1]; tipo: Literal["pedido_de_pesquisa"]; itemId: str; informado: Informado; busca: Busca; mercado: Mercado
class Oferta(BaseModel):     loja: str; produto: str; precoCentavos: int; moeda: Literal["BRL"]; link: str
class ResultadoDaPesquisa(BaseModel): versaoSchema: Literal[1]; tipo: Literal["resultado_da_pesquisa"]; itemId: str; pedidoVersao: int; pesquisadoEm: datetime; consultas: list[str]; situacao: Literal["encontrado", "sem_ofertas"]; ofertas: list[Oferta]

# lista/serper.py
class FalhaDaPesquisa(Exception): ...                                   # sem a resposta no texto
async def consultar(http: httpx.AsyncClient, chave: str, consulta: str) -> list[Oferta]   # já filtradas, na ordem recebida

# lista/pesquisa.py
async def preparar(llm: AsyncOpenAI, modelo: str, item_id: str, informado: Informado) -> PedidoDePesquisa     # camada 1
async def pesquisar(llm: AsyncOpenAI, modelo: str, http: httpx.AsyncClient, chave: str, pedido: PedidoDePesquisa, versao: int) -> ResultadoDaPesquisa   # camada 2
```

**Decisões**
- Limites de `Busca`: categoria até 60 caracteres, até 8 atributos de 80, de 1 a 2 consultas diferentes de 120 e até 5 exclusões de 40. `quantidade` não vai à OpenAI.
- A IA recebe `especificacoes` e `item` ocultados e `referencia` sem a parte depois de "?", também ocultada. As frases de busca passam pela mesma ocultação antes do Serper.
- `mascarar` ganha `codigos: bool = False`. Com ele, usado só aqui, uma sequência de 14 letras e números sem pontuação, no formato novo de CNPJ, é ocultada apenas quando os dois dígitos verificadores conferem. No plano e nos dois documentos, a regra atual não muda.
- `POST https://google.serper.dev/shopping`, com `X-API-KEY` e o corpo `{ q, gl: "br", hl: "pt-br" }`, tempo de 10 s e sem repetição automática. Os nomes dos campos da resposta são uma hipótese até o teste real.
- Preço aceito só no formato `R$ 1.234,56` ou `R$ 1.234`, inteiro. Parcela, valor mensal, faixa e outra moeda são descartados. Link com `https`, host e até 2.048 caracteres.
- Camada 2: a IA recebe `[{ posicao, produto, loja }]`, até 20 resultados, e devolve `{ "escolhidos": [int] }` por `json_schema` estrito. Posição fora da lista é ignorada. Resultados são tratados como dados, com a mesma frase do prompt atual. Fica a oferta mais barata por loja, sem diferenciar maiúsculas, e as três mais baratas.
- A segunda consulta só ocorre com menos de três ofertas, e os resultados das duas são reunidos.
- `python -m criarce.operacao testar-precos` lê as chaves do ambiente, pesquisa dez componentes comuns, mostra item, loja, preço e host do link e grava as respostas do Serper em `data/teste-precos/`, fora do Git. As chaves nunca aparecem.

- [ ] `test_pedido.py`: os dois exemplos da especificação são válidos; campo a mais, oferta sem `https` e preço zero são recusados
- [ ] `test_serper.py`, com `httpx.MockTransport`: cada descarte em tabela; 401, 429, tempo esgotado e JSON inválido viram `FalhaDaPesquisa`, sem corpo nem chave no texto do erro
- [ ] `test_pesquisa.py`: `informado` igual antes e depois; ofertas idênticas às do Serper simulado, mesmo com a IA devolvendo posições repetidas ou inexistentes; duas ofertas da mesma loja viram uma; pedidos capturados sem preço, quantidade nem consulta do link
- [ ] `test_codigos_de_componente_chegam_inteiros`: `MAX31855KASA01`, `ESP32-WROOM-32`, `HC-SR04`, `74HC595N` e `1N4007`; e um CNPJ fictício válido, com e sem pontuação, continua oculto
- [ ] Implementar, verificar e fazer o commit `feat: pesquisa de preços em duas camadas`
- [ ] **Parada.** O usuário cria a conta no Serper, põe `SERPER_API_KEY` no `.env` e executa o comando. Registrar em `docs/operacao.md` os nomes dos campos, o custo por consulta e o destino dos links, sem copiar respostas. Se os links não levarem às lojas, ou se os preços não conferirem, o usuário decide antes da tarefa 12

### Tarefa 11: versões, envio e histórico no servidor (#152)

**Arquivos**
- Criar: `backend/migracoes/0020_lista_versoes.sql`, `lista/{repositorio,historico,rotas}.py`, `backend/tests/lista/test_lista.py`
- Alterar: `app.py`, `idempotencia.py`, `documentos/{rotas,avisos,pareceres}.py`, `mentor/rotas.py`, `planos/repositorio.py`, `README.md`
- Testar: `test_isolamento.py`, `test_migrar.py`, `test_avisos.py`, `test_idempotencia.py`

**Produz**

```python
class ItemDaLista(BaseModel):
    id: str                                 # ^[0-9a-f]{32}$, criado pela tela com `novaChave`
    item: str; quantidade: int; especificacoes: str; referencia: str
    pedido: PedidoDePesquisa | None; resultado: ResultadoDaPesquisa | None
type Acao = Literal["itens", "pedido", "precos", "oferta", "envio"]
async def ler_atual(con: Conexao, conta: Conta, mentor_id: UUID) -> Versao | None
async def gravar_versao(con: Conexao, conta: Conta, mentor_id: UUID, acao: Acao, mudar: Callable[[Versao | None], list[ItemDaLista]]) -> Versao
def comparar(antes: Versao | None, depois: Versao) -> list[Mudanca]
```

```
GET  /api/mentor/startups/{id}/lista            -> { startup, versao: number|null, itens: [Item], enviadaEm: string|null }
PUT  /api/mentor/startups/{id}/lista            { versao: number|null, itens: [{ id, item, quantidade, especificacoes, referencia, retiradas?: [link] }] }
POST /api/mentor/startups/{id}/lista/envios     { versao: number } -> 201
GET  /api/mentor/startups/{id}/lista/historico?antes=<número> -> { alteracoes: [{ versao, acao, autoria, data, mudancas }], proxima: number|null }
GET  /api/documentos/lista                      -> { envios: [{ enviadaEm, autoria, itens: [Item, sem id] }] }
GET  /api/documentos                            -> ganha lista: { situacao: "aguardando"|"recebida", enviadaEm: string|null }
GET  /api/mentor/startups                       -> cada startup ganha listaEnviadaEm: string|null
Item = { id, item, quantidade, especificacoes, referencia, pesquisadoEm: string|null, ofertas: [Oferta] }   // pesquisadoEm com ofertas vazias: nada encontrado "incluido"|"retirado"|"campo"|"preco"|"oferta"|"pedido"|"envio", item: string, campo?: string, antes?: string, depois?: string }
```

**Decisões**
- `entities.lista_versoes`: `account_hash`, `numero int check (numero > 0)`, `equipe_id`, `autor_id` (para `users`), `acao` com os cinco valores, `criada_em default clock_timestamp()` e `envelope bytea`. Chave primária `(account_hash, numero)`. RLS ativo e forçado, e o gatilho `security.block_mutation`.
- Políticas: `app_agent_rw` lê só `acao = 'envio'` da própria conta e inclui na própria conta; `app_mentor_ro` lê a conta atual com vínculo ativo. A gravação do mentor lê com `assumir_mentor` e inclui com `assumir_conta`, sem `returning`, porque quem inclui não lê o rascunho.
- Envelope: `selar_json({"autoria", "itens"}, dek, f"lista|{account_hash}|{numero}")`.
- Toda gravação roda em `executar`, na conta da equipe com `usuario_id=None`, e trava `equipes`, `users` e o vínculo na ordem de `_travar_vinculo`, que ganha `exclusivo: bool` para o `FOR UPDATE`.
- `Efeito.entity_id` e `Gravado.entity_id` passam a aceitar nulo: a lista não está em `entity_registry`, e a coluna de `ledger.transactions` já aceita. O `depois` é o `hash_entidade` dos itens, e o `delta` leva só o número da versão.
- `PUT` compara os campos do mentor da versão lida com os da atual. Iguais, a gravação segue sobre a atual, porque só os preços mudaram no intervalo. Diferentes, `lista_alterada`, com "Esta lista mudou em outra janela."
- Item, especificações ou referência diferentes retiram `pedido` e `resultado` daquele item. Quantidade, não. Gravação sem mudança não cria versão. `retiradas` com um link que não existe mais é ignorado.
- O rascunho aceita de 0 a 50 itens. O envio exige de 1 a 50 e a versão atual: `lista_vazia` e `lista_alterada`. Reenviar a mesma versão sem mudança: `lista_ja_enviada`, "Esta lista já foi enviada."
- Histórico: 20 versões por página, com a comparação feita sobre 21. Preço por loja: a mesma loja com outro valor é `preco`; loja nova ou ausente é `oferta`.
- A startup nunca recebe `pedido`, número de versão nem rascunho. `lista` não é um tipo: `GET /api/documentos/lista` é registrada antes de `/{tipo}`.
- Aviso: evento `lista.enviada`, com `{"lista": "<número>"}`. `_reservar` atende os dois eventos, e assunto e corpo dependem do evento. Corpo: "A sua equipe recebeu uma lista de compras. Ela está em Meus documentos."

- [ ] Percurso por rota: criar, alterar, enviar, atualizar e reenviar, com o que cada lado vê a cada passo
- [ ] `PUT` com `ofertas`, `precoCentavos`, `pedido` ou `resultado` responde 400 e não grava; 51 itens, quantidade 0 e item vazio também
- [ ] `test_duas_janelas`: a segunda recebe `lista_alterada`, e nada se perde; `test_preco_no_intervalo`: gravação com versão anterior aos preços é aceita e os mantém
- [ ] `test_isolamento.py`: UPDATE e DELETE falham; `app_agent_rw` lê só envios; `app_mentor_ro` lê zero linhas sem vínculo e em outra equipe
- [ ] `comparar` em tabela: inclusão, retirada, cada campo, mudança de preço, oferta retirada e envio
- [ ] Fim do vínculo: a startup mantém os envios, e o próximo mentor continua da última versão. Gravação e fim do vínculo simultâneos terminam sem impasse
- [ ] Um e-mail por pessoa, sem item, mentor nem startup; o Resend fora do ar não desfaz o envio; sem `avisos`, nenhum evento
- [ ] Implementar, verificar e fazer o commit `feat: lista de compras com versões e envio`

### Tarefa 12: pesquisa de preços na API (ticket novo)

**Arquivos**
- Alterar: `lista/{rotas,repositorio}.py`, `ia/{rotas,limite}.py`, `migracoes/0020_lista_versoes.sql`, `login/dependencias.py`, `app.py`, `README.md`
- Testar: `backend/tests/lista/test_rota_precos.py`, `tests/ia/test_rotas.py`

**Produz**

```
POST /api/mentor/startups/{id}/lista/itens/{item}/precos -> 200, com a leitura de GET .../lista
GET | POST | DELETE /api/assistente                      -> atendem também o mentor
```

```python
async def reservar_pedido(pool: Pool, usuario_id: UUID, bloco: str, maximo: int = 20, chave: str | None = None) -> int | None
```

**Decisões**
- Sequência: vínculo; consentimento (403, "Autorize a pesquisa para continuar."); chave já concluída devolve a leitura atual; limite; pedido gravado ou reaproveitado; Serper e IA, sem conexão presa; resultado gravado. Prazo total de 55 s, como nas sugestões.
- São dois `executar`: `lista.pedido`, com a chave seguida de `:pedido`, e `lista.precos`, com a própria chave. Se a segunda camada falha, o pedido permanece, e a nova tentativa começa nele.
- O resultado é gravado sobre a versão atual, se `informado`, menos a quantidade, ainda é o do pedido. Caso contrário, `item_alterado`, "O item mudou durante a pesquisa. Pesquise de novo." Mudanças em outros itens não impedem.
- `sugestoes_ia` ganha `chave text`, com índice único parcial `(usuario_id, chave)`. A mesma chave em andamento responde 409 com `Retry-After: 5`, sem nova consulta. Depois de 60 s, `pesquisa_interrompida`, e a tela usa outra chave. O limite do mentor é 60, com o bloco `precos`.
- Para o mentor, `disponivel` exige as duas chaves. `POST /api/plans/.../sugestoes` e as sugestões dos documentos continuam só para a startup.
- Falha: 502, "Não foi possível pesquisar agora. A lista não foi alterada." Limite: 429, com o texto da TelaMontarLista. Sem configuração: 404.

- [ ] Percurso com a OpenAI e o Serper simulados: duas versões, `pedido` e `precos`, e os dois JSON válidos no banco
- [ ] `test_edicao_de_outro_item_durante_a_pesquisa`: as duas alterações ficam na lista, e `test_item_muda_durante_a_pesquisa` recebe `item_alterado`, sem ofertas gravadas
- [ ] Mesma chave repetida, ao mesmo tempo e depois: uma só consulta ao Serper; falha na camada 2 e nova tentativa: um só pedido à IA na camada 1
- [ ] Sem consentimento, sem vínculo, sem chaves e no 61º item, com zero pedidos externos
- [ ] `test_sem_conexao_presa`: durante a chamada simulada, o pool não tem conexão em uso
- [ ] Implementar, verificar e fazer o commit `feat: preços dos itens na API`

### Tarefa 13: montar a lista, para o mentor (#153)

**Arquivos**
- Criar: `src/features/lista/{tipos.ts,cliente-lista.ts,schema.ts}`, `components/{TelaMontarLista,MontarListaDaApi,ItemDaLista,Ofertas,HistoricoDaLista,AutorizacaoDaPesquisa}.tsx`, `src/features/prototipo/components/MontarListaDoPrototipo.tsx`, `src/app/mentor/[startup]/lista/page.tsx`, `src/features/lista/__tests__/montar.test.tsx`
- Alterar: `mentor/{cliente-mentor.ts,rascunhos.ts,components/TelaStartupsMentor.tsx}`, `prototipo/{store.ts,dados-iniciais.ts}`, `scripts/gerar-paridade.ts`

**Decisões**
- `schema.ts` repete os limites da seção 6.1, com casos em `gerar-paridade.ts`. Os textos têm a contagem UTF-16 da tarefa 1.
- Um `PUT` por vez, ao sair do campo, com a mesma regra da tarefa 3: sem resposta definitiva, repete-se o mesmo envio antes do mais novo. Um item sem nome fica na tela, com o erro no campo, e os demais são salvos. "Enviar lista" fica disponível só com tudo salvo.
- A pesquisa percorre os itens sem ofertas, um pedido por vez. "Parar" cancela o pedido e relê a lista, porque o servidor pode ter concluído. Uma falha interrompe a sequência e mantém o que já foi encontrado.
- A edição continua liberada durante a pesquisa. A resposta dos preços atualiza só as ofertas, sem tocar nos campos.
- A autorização usa o texto da prévia da TelaMontarLista, sem alteração, com as ações da mesma prévia.
- Links com `target="_blank"` e `rel="noopener noreferrer"`, e "abre em outra aba" para leitores de tela.
- No protótipo, a lista e os envios entram no estado com `catch` próprio, e as ofertas são fixas e identificadas como fictícias.

- [ ] Item salvo ao sair do campo; falha mantém o texto; `lista_alterada` com as duas escolhas
- [ ] Pesquisa: andamento, parar, sem resultado, falha, limite e `item_alterado`, com os textos do README; sem configuração, a ação não existe, e a lista é enviada assim mesmo
- [ ] Editar o item B durante a pesquisa do A mantém o que foi digitado e as ofertas de A
- [ ] Confirmação com nome da startup, total de itens e itens sem preços; "Atualizar lista" depois do primeiro envio; histórico com página seguinte
- [ ] Implementar, conferir por teclado, nos dois temas e nas quatro larguras, verificar e fazer o commit `feat: tela de montar a lista de compras`

### Tarefa 14: lista recebida, para a startup (#153)

**Arquivos**
- Criar: `src/features/lista/components/{TelaListaCompras,ListaDaApi}.tsx`, `src/features/prototipo/components/ListaDoPrototipo.tsx`, `src/app/documentos/lista/page.tsx`, `src/features/lista/__tests__/recebida.test.tsx`
- Alterar: `documentos/components/{DocumentosDaApi,TelaDocumentos}.tsx`, `documentos/tipos.ts`, `equipe/components/TelaEquipe.tsx`, `prototipo/components/{DocumentosDoPrototipo,EquipeDoPrototipo}.tsx`

**Decisões**
- `Ofertas`, da tarefa 13, serve às duas telas, com `retirar` opcional.
- O cartão da lista usa `outros`, de `TelaDocumentos`. Sem a leitura, não aparece como "Aguardando o mentor": a falha já é mostrada pela tela.
- "Desfazer equipe" usa "Envios, pareceres, listas de compras e fases concluídas" quando há lista enviada ou quando não se sabe.
- `lista` é um segmento fixo e tem precedência sobre `[tipo]`. Conferir no guia do Next, também com `output: "export"`.

- [ ] Aguardando, sem quantidade de itens; recebida, com data; listas anteriores só com dois envios ou mais; endereço aberto antes do envio leva a "Meus documentos"
- [ ] Data da pesquisa e pedido de conferência junto das ofertas; item sem ofertas; falha com "Tentar novamente"
- [ ] Protótipo: Helena envia, e Marina passa a ver a lista, sem nenhum pedido à API
- [ ] Implementar, verificar e fazer o commit `feat: lista de compras recebida`

### Tarefa 15: validação e documentação (#154)

**Arquivos**
- Alterar: `scripts/smoke-stack.sh`, `README.md`, `docs/operacao.md`, `docs/fases/`, `backend/tests/test_documentos.py`

**Decisões**
- A validação usa uma stack descartável, `criarce-teste-e4`, com portas próprias em `127.0.0.1`, contas fictícias e serviços simulados. A stack `criarce`, com dados reais, não é usada.
- `docs/operacao.md` explica `SERPER_API_KEY`, o comando de teste, o custo e como desligar a pesquisa.

- [ ] `test_nada_vaza`, ampliado: marcadores em uma seção, em um item e em uma oferta não aparecem em log, `agent_action_log`, `transactions`, `outbox_events` nem no e-mail simulado
- [ ] Nos containers: percurso com duas pessoas e um mentor; queda do banco, da OpenAI, do Serper e do Resend no meio; fim do vínculo durante a pesquisa; `smoke-stack.sh` com os dois documentos e a lista
- [ ] No navegador: V1.9 no protótipo, teclado, dois temas e quatro larguras em todas as telas novas
- [ ] Conferir os 21 critérios da seção 11 da especificação, um a um, e o alinhamento final com o design system
- [ ] Remover a stack de teste, fazer o commit `docs: validação da entrega 4` e encerrar com a revisão do ramo

## Critérios e tarefas

| Critério | Tarefas | Critério | Tarefas | Critério | Tarefas |
|---|---|---|---|---|---|
| 1 | 3, 5 | 8 | 8 | 15 | 12, 13 |
| 2 | 1, 3 | 9 | 11, 13, 14 | 16 | 5, 12 |
| 3 | 2, 4 | 10 | 10, 13 | 17 | 1, 6, 11 |
| 4 | 3 | 11 | 10, 12 | 18 | 11 |
| 5 | 6, 7 | 12 | 10, 11 | 19 | 9 |
| 6 | 6, 7 | 13 | 11, 13 | 20 | 7, 13 a 15 |
| 7 | 4, 6, 7 | 14 | 11, 12 | 21 | 15 |
