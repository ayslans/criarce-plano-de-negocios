# Salvar na última tela volta à lista de planos: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** na última tela do plano (Relatório, slug `relatorio`), o botão "Salvar" leva a pessoa à lista de planos (`/planos`).

**Architecture:** a mudança fica só em `WizardNavigation`, que já decide o destino do botão principal: com tela seguinte, vai para ela; sem tela seguinte, passa a ir para `/planos`. A gravação continua onde está. `aoSalvar` valida e grava a tela atual, e o `useAutosave` de `src/app/(dashboard)/planos/[id]/layout.tsx` envia o que estiver pendente ao desmontar, o que acontece ao sair de `/planos/[id]`.

**Tech Stack:** Next.js 16 (App Router, `useRouter` de `next/navigation`), React 19, Vitest e Testing Library.

**Spec:** pedido do usuário em 2026-12-21: "após concluir o plano de negócios, ao clicar no botão salvar, o app deve retornar para tela de início". Decisão do usuário: a tela de início é a lista de planos (`/planos`), não a tela de entrada (`/entrar`).

## Global Constraints

- Textos de interface e commits em pt-BR, sem travessão.
- Código direto, com early returns e sem `any`.
- O rótulo do botão na última tela continua "Salvar"; nas demais, "Salvar e continuar".
- Destino fixo: `/planos`. Na demonstração estática (`GITHUB_PAGES=1`), o `basePath` é aplicado pelo próprio `router.push`.

## Review Focus

1. **Edição pendente ao sair:** um campo alterado há menos de 800 ms precisa chegar ao servidor. Isso já é coberto por "desmontar antes de 800 ms envia o PATCH pendente" em `src/features/plano/__tests__/autosave.test.tsx`; a Task 1 só confere que ele continua passando.
2. **Tela com erro de validação:** se `aoSalvar` devolver `false`, o botão não navega. Teste na Task 1.
3. **Relatório sem formulário:** o Relatório não registra `aoSalvar` (`null` no `useSalvarTela`), e o botão precisa navegar mesmo assim. Teste na Task 1.
4. **Telas do meio:** "Salvar e continuar" segue indo para a próxima tela, nunca para `/planos`. Teste na Task 1.
5. **Falha de rede ao sair:** se o PATCH final falhar, o erro some com a tela. Fica como está (comportamento atual de qualquer navegação); fora do escopo.

---

### Task 1: botão Salvar da última tela leva a `/planos`

**Files:**
- Modify: `src/components/layout/WizardNavigation.tsx` (função `salvarEContinuar`)
- Test: `src/components/layout/__tests__/shell.test.tsx` (bloco `describe("WizardNavigation")`)

**Interfaces:**
- Consumes: `proximaTela(slug)` de `src/lib/etapas.ts`; `push` do `useRouter`, já mockado no teste como `push`.
- Produces: nenhuma interface nova. A assinatura de `WizardNavigation({ slug, planId, aoSalvar })` não muda.

- [ ] **Step 1: Trocar o teste atual e escrever os novos**

No `describe("WizardNavigation")`, substitua o teste "na última tela o botão principal vira Salvar e não navega" por estes. Limpe o mock antes de cada um (`beforeEach(() => push.mockClear())` dentro do `describe`), pois `push` é compartilhado pelo arquivo.

```tsx
it("na última tela o botão Salvar grava e volta à lista de planos", async () => {
  const aoSalvar = vi.fn()
  render(<WizardNavigation slug="relatorio" planId="p1" aoSalvar={aoSalvar} />)
  await userEvent.click(screen.getByRole("button", { name: "Salvar" }))
  expect(aoSalvar).toHaveBeenCalledOnce()
  expect(push).toHaveBeenCalledExactlyOnceWith("/planos")
  expect(screen.queryByRole("button", { name: "Salvar e continuar" })).not.toBeInTheDocument()
})

it("na última tela sem formulário (aoSalvar ausente) também volta à lista", async () => {
  render(<WizardNavigation slug="relatorio" planId="p1" />)
  await userEvent.click(screen.getByRole("button", { name: "Salvar" }))
  expect(push).toHaveBeenCalledExactlyOnceWith("/planos")
})

it("com erro de validação (aoSalvar devolve false) não navega", async () => {
  render(<WizardNavigation slug="relatorio" planId="p1" aoSalvar={() => false} />)
  await userEvent.click(screen.getByRole("button", { name: "Salvar" }))
  expect(push).not.toHaveBeenCalled()
})

it("nas demais telas Salvar e continuar vai para a próxima tela", async () => {
  render(<WizardNavigation slug="parecer" planId="p1" />)
  await userEvent.click(screen.getByRole("button", { name: "Salvar e continuar" }))
  expect(push).toHaveBeenCalledExactlyOnceWith("/planos/p1/relatorio")
})
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/components/layout/__tests__/shell.test.tsx`
Expected: FAIL nos dois primeiros testes novos (`push` não chamado com `"/planos"`); os outros dois passam.

- [ ] **Step 3: Implementar em `salvarEContinuar`**

Depois do early return de `valido === false`, navegue para `/planos/${planId}/${proxima.tela.slug}` quando houver `proxima`, senão para `/planos`. Use uma única chamada de `router.push` com ternário. O rótulo do botão não muda.

- [ ] **Step 4: Rodar e ver passar, com o autosave**

Run: `npx vitest run src/components/layout/__tests__/shell.test.tsx src/features/plano/__tests__/autosave.test.tsx`
Expected: PASS em todos, inclusive "desmontar antes de 800 ms envia o PATCH pendente sem keepalive e atualiza o cache".

- [ ] **Step 5: Verificação completa**

Run: `npm run lint`, `npm run typecheck` e `npm run test`
Expected: os três sem erro.

- [ ] **Step 6: Conferir no navegador**

Com `npm run dev`, abra um plano em `/planos/<id>/relatorio` e clique em "Salvar".
Expected: a URL passa a ser `/planos` e a lista mostra o plano. Volte a uma tela com campo, altere um valor, vá ao Relatório pelo menu e clique em "Salvar": ao reabrir o plano, o valor está gravado.

- [ ] **Step 7: Commit**

```bash
git add src/components/layout/WizardNavigation.tsx src/components/layout/__tests__/shell.test.tsx
git commit -m "feat: Salvar na última tela volta à lista de planos"
```
