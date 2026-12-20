# Orientações (i) por seção: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Colocar um botão (i) ao lado do título de cada seção do plano, que abre um painel explicando a finalidade e como responder cada campo.

**Architecture:** Um componente `BotaoOrientacao` (Popover do Base UI) é renderizado por `CartaoSecao` quando recebe a prop `orientacao`. Os textos ficam em um arquivo de conteúdo por domínio, fora dos componentes. Um teste percorre as telas e exige que todo campo digitável tenha orientação, para que campos novos não fiquem sem explicação.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Tailwind 4, `@base-ui/react` 1.9 (`popover`), `@phosphor-icons/react`, Vitest e Testing Library. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-20-orientacoes-secoes.md` (contém todos os textos, já na redação final)

## Global Constraints

- Os textos são copiados literalmente da spec. `-` na coluna Exemplo significa omitir `exemplo`.
- Textos em pt-BR, sem travessão (`—` ou `–`). Código direto, sem `any` e sem ternários aninhados.
- O painel abre por clique, toque ou teclado, nunca só ao passar o mouse.
- O botão fica fora do `<h2>`, para não alterar o nome acessível do título e da região.
- Nome acessível do botão: `Como preencher: <título>`; em seções só de resultado, `Como ler: <título>`.
- As ajudas curtas sob os campos, o motor, os schemas e os dados salvos não mudam.
- São 59 seções: 15 em `ORIENTACOES_ESTRATEGICO`, 6 em `ORIENTACOES_MERCADO` e 38 em `ORIENTACOES_FINANCEIRO`.
- Ler o guia relevante em `node_modules/next/dist/docs/` antes de usar qualquer API do Next (este plano não exige nenhuma nova).
- Commits terminam com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Abrir o (i) com um campo editado e ainda em foco: o texto digitado é preservado e o rascunho é salvo.
2. Tela de 375 px com uma seção longa (Custos fixos, 14 campos): o painel cabe na tela, rola por dentro e pode ser fechado.
3. Uso só com teclado: Enter abre, Esc fecha e o foco volta ao botão (i).
4. Campos condicionais (ocupação do MEI, ISS e ICMS no Presumido e no Real): continuam cobertos pela orientação em cada regime.
5. Título longo em tela estreita: o botão (i) não é empurrado para fora do cartão.

Itens 1, 3 e 4 têm teste automatizado (Tasks 1 a 3). Itens 2 e 5 dependem de layout real e são conferidos no navegador (Task 3).

---

### Task 1: Botão (i) e painel

**Files:**
- Create: `src/components/shared/BotaoOrientacao.tsx`
- Modify: `src/components/shared/CartaoSecao.tsx`
- Test: `src/components/shared/__tests__/orientacao.test.tsx`

**Interfaces:**
- Produces, em `BotaoOrientacao.tsx`:
  - `type ItemOrientacao = { campo: string; como: string; exemplo?: string }`
  - `type Orientacao = { finalidade: string; itens: readonly ItemOrientacao[]; leitura?: true }`
  - `function BotaoOrientacao({ titulo, orientacao }: { titulo: string; orientacao: Orientacao })`
- Produces, em `CartaoSecao.tsx`: prop opcional `orientacao?: Orientacao`.

- [ ] **Step 1: Escrever os testes**

```tsx
const orientacao = { finalidade: "Define quanto cobrar.", itens: [{ campo: "Preço de venda", como: "Quanto o cliente paga.", exemplo: "R$ 450" }] }
const abrir = () => screen.getByRole("button", { name: "Como preencher: Preço" })

it("abre com finalidade, campo, resposta e exemplo", async () => {
  render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
  expect(screen.queryByText("Define quanto cobrar.")).not.toBeInTheDocument()
  await userEvent.click(abrir())
  const painel = await screen.findByRole("dialog", { name: "Preço" })
  for (const texto of ["Define quanto cobrar.", "Preço de venda", "Quanto o cliente paga.", "Exemplo: R$ 450"])
    expect(within(painel).getByText(texto)).toBeInTheDocument()
})

it("abre com Enter, fecha com Esc e devolve o foco", async () => {
  render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
  abrir().focus()
  await userEvent.keyboard("{Enter}")
  await screen.findByRole("dialog")
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  expect(abrir()).toHaveFocus()
})

it("fecha pelo botão Fechar", async () => {
  render(<CartaoSecao titulo="Preço" orientacao={orientacao}>x</CartaoSecao>)
  await userEvent.click(abrir())
  await userEvent.click(await screen.findByRole("button", { name: "Fechar" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
})

it("seção de resultado usa Como ler e não muda o nome do título", () => {
  render(<CartaoSecao titulo="Preço" orientacao={{ ...orientacao, leitura: true }}>x</CartaoSecao>)
  expect(screen.getByRole("button", { name: "Como ler: Preço" })).toBeInTheDocument()
  expect(screen.getByRole("heading", { name: "Preço" })).toBeInTheDocument()
  expect(screen.getByRole("region", { name: "Preço" })).toBeInTheDocument()
})

it("sem orientação não há botão", () => {
  render(<CartaoSecao titulo="Preço">x</CartaoSecao>)
  expect(screen.queryByRole("button")).not.toBeInTheDocument()
})
```

- [ ] **Step 2:** rodar `npx vitest run src/components/shared/__tests__/orientacao.test.tsx`. Esperado: FAIL.
- [ ] **Step 3: Implementar `BotaoOrientacao`** com `Popover.Root/Trigger/Portal/Positioner/Popup/Title/Description/Close`:
  - Gatilho: `Button` do projeto, `type="button"`, `variant="ghost"`, `size="icon"`, ícone `Info` do Phosphor (20 px, `aria-hidden`), classes `size-11 -my-2 shrink-0 print:hidden` (alvo de toque de 44 px).
  - `Positioner`: `side="bottom"`, `align="start"`, `sideOffset={8}`, `collisionPadding={16}`, `z-50`.
  - `Popup`: `w-[min(28rem,calc(100vw-2rem))]`, `max-h-[min(32rem,var(--available-height))]`, `overflow-y-auto`, fundo `bg-superficie-elevada`, borda `border-borda`, raio `var(--raio-card)`.
  - Conteúdo: título, `finalidade` em `Popover.Description`, `<dl>` com `campo` em `<dt>`, `como` em `<dd>` e, se houver, outro `<dd>` com `Exemplo: ${exemplo}` em `text-texto-suave`.
  - Botão de fechar com ícone `X` e `aria-label="Fechar"`, no topo do painel, em posição `sticky`.
- [ ] **Step 4: Alterar `CartaoSecao`:** título e botão em uma linha `flex items-center gap-1`, o `<h2>` com `min-w-0` e o botão como irmão dele.
- [ ] **Step 5:** rodar o teste do Step 2 e depois `npm run test`. Esperado: PASS.
- [ ] **Step 6: Commit** `feat(ui): botão (i) com orientação por seção`.

### Task 2: Telas estratégicas e de mercado

**Files:**
- Create: `src/features/estrategico/orientacoes.ts`, `src/features/mercado/orientacoes.ts`
- Create: `src/features/__tests__/verificar-orientacoes.ts`
- Modify: `FormularioCapa`, `FormularioSumario`, `FormularioFofa`, `CartaoFofa`, `FormularioMarketing`, `FormularioOperacional` e `FormularioParecer` em `src/features/estrategico/components/`; `FormularioMercado`, `SecaoFornecedores` e `SecaoConcorrentes` em `src/features/mercado/components/`
- Test: `src/features/__tests__/orientacoes.test.tsx`

**Interfaces:**
- Consumes: `Orientacao`, prop `orientacao` de `CartaoSecao` (Task 1).
- Produces:
  - `ORIENTACOES_ESTRATEGICO` e `ORIENTACOES_MERCADO`, declarados com `satisfies Record<string, Orientacao>` e com as chaves da spec.
  - `verificarOrientacoes(condicionais?: readonly string[]): Promise<void>` em `verificar-orientacoes.ts`, usado também na Task 3.

- [ ] **Step 1: Escrever o verificador.** Para cada cartão da tela (`h2` dentro de `section[aria-labelledby]`), compara os dois sentidos: todo campo digitável tem item, e todo item corresponde a algo visível. Os nomes dos campos têm sufixos ("Valor, Máquina 1", "Nome do concorrente 1"), por isso a comparação é por prefixo.

```ts
const nomeDe = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) =>
  el.getAttribute("aria-label") ?? el.labels?.[0]?.textContent ?? ""

/** `condicionais`: campos explicados que só aparecem em algumas situações. */
export async function verificarOrientacoes(condicionais: readonly string[] = []) {
  const cartoes = screen.getAllByRole("region").filter((r) => r.querySelector("h2"))
  expect(cartoes.length).toBeGreaterThan(0)
  for (const cartao of cartoes) {
    const titulo = cartao.querySelector("h2")!.textContent!
    const botao = within(cartao).getByRole("button", { name: /^Como (preencher|ler): / })
    await userEvent.click(botao)
    const painel = await screen.findByRole("dialog", { name: titulo })
    const campos = [...painel.querySelectorAll("dt")].map((dt) => dt.textContent!)
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    if (botao.getAttribute("aria-label")!.startsWith("Como ler")) continue

    const controles = cartao.querySelectorAll<HTMLInputElement>("input:not([type=checkbox]), select, textarea")
    const nomes = [...controles].map(nomeDe)
    for (const nome of nomes) expect(campos.some((c) => nome.startsWith(c)), `"${titulo}" sem orientação para "${nome}"`).toBe(true)
    const visivel = `${cartao.textContent} ${nomes.join(" ")}`.toLowerCase()
    for (const campo of campos.filter((c) => !condicionais.includes(c)))
      expect(visivel, `"${campo}" não existe em "${titulo}"`).toContain(campo.toLowerCase())
  }
}
```
- [ ] **Step 2: Escrever os testes** em `orientacoes.test.tsx`, reaproveitando o preparo de `estrategico.test.tsx` (mocks de `next/navigation` e `next-themes`, `emTela`, `hidratar`):
  - `it.each` com as sete telas (Capa, Sumário, FOFA, Marketing, Operacional, Parecer, Mercado): renderiza, clica em todos os botões cujo nome começa com "Adicionar" e chama `await verificarOrientacoes()`.
  - `"abrir o (i) preserva o que foi digitado"`: em `FormularioCapa`, digita "AgroSensor" em "Nome da empresa", clica em "Como preencher: Identificação do plano", fecha com Esc; o campo mantém "AgroSensor" e `usePlanStore.getState().plano?.capa.empresa` é "AgroSensor".
  - `"os textos seguem o padrão"`: `Object.keys` tem 15 e 6 chaves; nenhum `finalidade`, `como` ou `exemplo` é vazio nem contém `—` ou `–`; nenhuma `finalidade` se repete.
- [ ] **Step 3:** rodar `npx vitest run src/features/__tests__/orientacoes.test.tsx`. Esperado: FAIL.
- [ ] **Step 4: Criar os dois arquivos de conteúdo** com os textos da spec, na mesma ordem.
- [ ] **Step 5: Ligar cada cartão à sua chave.** O título de cada chave está no cabeçalho da spec. Em `CartaoFofa`, acrescentar a prop `orientacao: Orientacao` e passar `ORIENTACOES_ESTRATEGICO[q.nome]`.
- [ ] **Step 6:** rodar o teste do Step 3, `npm run lint` e `npm run typecheck`. Esperado: PASS.
- [ ] **Step 7: Commit** `feat: orientações das telas estratégicas e de mercado`.

### Task 3: Telas financeiras e conferência visual

**Files:**
- Create: `src/features/financeiro/orientacoes.ts`
- Modify, em `src/features/financeiro/components/`: `CartaoTabela`, `GrupoInvestimento` e `CartaoFinanciamento` (repassam a prop `orientacao: Orientacao`, obrigatória); `FormularioInvestimentos`, `PrazosEstoques`, `ResumoInvestimento`, `FormularioFaturamento`, `FormularioMaoDeObra`, `CamposCustosFixos`, `FormularioCustos`, `CamposRegime`, `TabelaTributos`, `FormularioFinanciamento`, `TabelaAmortizacao`, `FormularioSazonalidade`, `ParametrosIndicadores`, `TelaDreIndicadores`, `TabelaIndicadores`, `GraficoReceitaLucro`, `GraficoComposicaoCustos`, `Cenarios`
- Modify: `README.md` (linha "Experiência" da tabela Funcionalidades: acrescentar "orientação (i) em cada seção")
- Test: `src/features/__tests__/orientacoes.test.tsx`

**Interfaces:**
- Consumes: `Orientacao` (Task 1), `verificarOrientacoes` (Task 2).
- Produces: `ORIENTACOES_FINANCEIRO`, com as 38 chaves da spec. `leitura: true` nas 11 seções só de resultado: `resumoInvestimento`, `resumoFaturamento`, `comparacaoRegimes`, `resumoFinanciamento`, `amortizacao`, `dre`, `indicadores`, `realizacao`, `graficoReceitaLucro`, `graficoCustos`, `cenarios`. `fin3` reutiliza os itens de `fin2`.

- [ ] **Step 1: Escrever os testes:**
  - `it.each` com as oito telas financeiras, no mesmo formato da Task 2. Antes de renderizar, `atualizarSecao` define `financiamentos.principal` com valor 50000 e prazo 36, para a tabela de amortização aparecer.
  - `it.each` com MEI, SIMPLES, PRESUMIDO e REAL em `FormularioTributos`: seleciona o regime no campo "Regime tributário" e chama `verificarOrientacoes(CONDICIONAIS)`, em que `CONDICIONAIS` são os rótulos "Ocupação do MEI", "Alíquota de ISS" e os quatro de ICMS. O caso de Tributos do teste anterior também recebe `CONDICIONAIS`.
  - Ampliar `"os textos seguem o padrão"` para as 38 chaves, com `finalidade` única entre os três arquivos.
- [ ] **Step 2:** rodar o teste. Esperado: FAIL.
- [ ] **Step 3: Criar `orientacoes.ts`** com os textos da spec e ligar cada cartão à sua chave. Em `FormularioInvestimentos`, o grupo `outros` usa `outrosInvestimentos`.
- [ ] **Step 4:** rodar `npm run test`, `npm run lint`, `npm run typecheck` e `npm run build`. Esperado: tudo passa. Conferir também `GITHUB_PAGES=1 npx next build`, apagar `out/` e a variável e refazer `npm run build`.
- [ ] **Step 5: Conferir no navegador** com `preview_start`, em 1280 px e 375 px, temas claro e escuro:
  - Custos fixos: painel dentro da tela, com rolagem interna e botão Fechar sempre visível.
  - Títulos longos: em "Demonstrativo de resultados (DRE)" e "Consumidores pessoa jurídica", o (i) fica dentro do cartão.
  - `document.documentElement.scrollWidth` não passa de `innerWidth` com o painel aberto.
- [ ] **Step 6: Commit** `feat: orientações das telas financeiras`.

## Fora deste plano

Tour guiado, vídeos, textos editáveis pela equipe dentro do app e mudança das ajudas curtas sob os campos.
