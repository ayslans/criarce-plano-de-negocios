# Protótipo navegável da Jornada Hard: plano de implementação

> **Para agentes:** executar com superpowers:subagent-driven-development, uma tarefa por vez, em sequência.

**Objetivo:** transformar a demonstração do GitHub Pages em um protótipo do app, com três usuários de teste e o percurso completo entre startup e mentora.

**Arquitetura:** as rotas novas são arquivos `*.demo.tsx`, que só existem no build com `GITHUB_PAGES=1` (veja `pageExtensions` em `next.config.ts`). O estado fica em uma store zustand com `persist` no `localStorage`. O Plano de Negócios usa as telas atuais, com um plano por startup de teste.

**Especificação:** `docs/superpowers/specs/2026-12-24-jornada-hard-design.md`, seções 6, 7 e 13. **Design system:** `docs/design-system/` (README, 01, 02, tokens.css, `components/*/README.md` e `preview.html`).

## Restrições globais

- O app com servidor não muda: mesmas rotas, cores, textos e comportamento. Todo efeito do protótipo depende de `modoDemo` (`src/features/plano/cliente-planos.ts`) ou de um arquivo `*.demo.tsx`.
- Next 16.5.3: ler o guia pertinente em `node_modules/next/dist/docs/` antes de escrever código de rota. A exportação é estática: sem `searchParams` no servidor, sem redirecionamento no servidor, e toda rota dinâmica com `generateStaticParams`.
- TypeScript `strict`, sem `any`. Nenhuma dependência nova. Código direto: retornos antecipados, funções curtas, ternário só em linha única e nunca aninhado.
- Textos em português do Brasil, formais e acolhedores, sem travessão. "IA", nunca "AI". Falas, títulos e rótulos são os das prévias do design system, com o nome da pessoa no lugar de "Marina".
- Só dados fictícios. Nenhum e-mail, senha ou pedido de rede.
- Visual conforme as prévias, com Tailwind e os tokens de `globals.css`. Não copiar as classes `jh-*`. Ícones Phosphor; `Button` e `buttonVariants` existentes, com altura mínima de 44 px nas telas novas (`min-h-11`).
- Acessibilidade: teclado, foco visível, rótulos ligados aos campos, erro junto do campo, contraste AA, movimento reduzido. Sem rolagem horizontal em 360 px.
- Um Ivo por tela, com fala fixa. Ele não aparece na área da mentora, em erros nem no relatório.
- Testes com Vitest e Testing Library, no padrão dos vizinhos em `__tests__`.

## Pontos de atenção na revisão

1. Planos que visitantes salvaram na demonstração anterior (`criarce:plano:demo-*`) nunca são alterados nem apagados, nem por "Recomeçar".
2. Registro corrompido ou de formato antigo no `localStorage` volta aos dados iniciais, sem tela quebrada.
3. Abrir uma rota direto, sem usuário escolhido ou com o papel errado, leva à entrada, sem piscar conteúdo do outro papel.
4. Documento em avaliação ou aceito não aceita edição por nenhum caminho, inclusive pelo endereço direto da tela do plano.
5. Links e imagens funcionam na subpasta `/criarce-plano-de-negocios`.

---

### Tarefa 1: base, dados e entrada

**Arquivos**
- Criar em `src/features/prototipo/`: `tipos.ts`, `dados-iniciais.ts`, `plano-exemplo.ts`, `store.ts`, `components/FaixaPrototipo.tsx`, `components/UsuariosTeste.tsx`, `components/GuardaPrototipo.tsx`, `components/BarraJornada.tsx`, `__tests__/store.test.ts`, `__tests__/entrada-prototipo.test.tsx`.
- Criar em `src/components/ui/`: `personagem.tsx`, `etiqueta.tsx`, com teste do personagem.
- Alterar: `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/button.tsx`, `src/features/entrada/components/TelaEntrada.tsx`, `src/components/layout/Topbar.tsx`, `src/components/layout/BotaoSair.tsx`, `src/app/(dashboard)/planos/[id]/layout.tsx` (ids) e os testes afetados. Remover `FormularioEntrada` se ficar sem uso; `validarEntrada` e testes saem junto só se ninguém mais os usar.

**Interfaces que as próximas tarefas usam**

```ts
// tipos.ts
export type UsuarioId = "marina" | "caio" | "helena"
export type StartupId = "marina" | "caio" // a startup é identificada por quem a representa
export type TipoDocumento = "plano" | "requisitos" | "levantamento"
export type Situacao = "nao-iniciado" | "em-preenchimento" | "em-avaliacao" | "ajustes" | "aceito"
export type Trilha = "ideacao" | "tracao"
export type Perfil = { nome: string; startup: string; papel: string; cidade: string; telefone: string; maiorDeIdade: boolean }
export type Parecer = { resultado: "aceito" | "ajustes"; orientacao: string; prazo: string | null; autoria: string; data: string } // datas em AAAA-MM-DD
export type Documento = { situacao: Situacao; respostas: Record<string, string>; enviadoEm: string | null; pareceres: Parecer[] } // o mais novo no fim
export type Jornada = { perfil: Perfil | null; trilha: Trilha | null; documentos: Record<TipoDocumento, Documento> }
export type Usuario = { id: UsuarioId; nome: string; papel: "startup" | "mentor"; descricaoPapel: string; texto: string; etiqueta: string }
export const editavel = (situacao: Situacao): boolean // false em "em-avaliacao" e "aceito"
export const planoDaStartup: Record<StartupId, string> // { marina: "prototipo-marina", caio: "prototipo-caio" }
export const nomesDocumento: Record<TipoDocumento, string>

// store.ts, chave "criarce:prototipo", com `version` e validação zod ao ler
export const usePrototipo: UseBoundStore<...> // estado: { sessao: UsuarioId | null; startups: Record<StartupId, Jornada> }
export const entrarComo: (id: UsuarioId) => void
export const sair: () => void
export const recomecar: () => void // dados iniciais e sessão nula; recria só os dois planos do protótipo
export const salvarPerfil: (id: StartupId, perfil: Perfil) => void
export const escolherTrilha: (id: StartupId, trilha: Trilha) => void
export const responder: (id: StartupId, tipo: "requisitos" | "levantamento", campo: string, valor: string) => void // passa a "em-preenchimento"; sem efeito quando não editável
export const iniciarPlano: (id: StartupId) => void // "nao-iniciado" vira "em-preenchimento"
export const enviar: (id: StartupId, tipo: TipoDocumento) => void // só de estado editável; vira "em-avaliacao"
export const registrarParecer: (id: StartupId, tipo: TipoDocumento, parecer: Pick<Parecer, "resultado" | "orientacao" | "prazo">) => void // só de "em-avaliacao"; exige orientação, e prazo quando "ajustes"; lança erro se faltar

// components/GuardaPrototipo.tsx
export function GuardaPrototipo(props: { papel: "startup" | "mentor"; children: ReactNode }): ReactNode // espera a leitura do navegador; sem o papel certo, leva a /entrar
export function useStartupAtual(): { id: StartupId; jornada: Jornada } // só dentro da guarda "startup"
// components/BarraJornada.tsx
export function BarraJornada(props: { variante: "startup" | "mentor"; atual?: "jornada" | "documentos" | "avaliacoes" } | { variante: "passo"; passo: 1 | 2 }): ReactNode
// ui/personagem.tsx
export function Personagem(props: { pose: "acenando" | "frente" | "apontando" | "pensando" | "aprovando"; tamanho?: "inteiro" | "padrao" | "mini"; coluna?: boolean; children: ReactNode }): ReactNode
// ui/etiqueta.tsx
export function Etiqueta(props: { tom?: "neutro" | "info" | "marca" | "alerta" | "aceito"; children: ReactNode }): ReactNode
export function EtiquetaSituacao(props: { situacao: Situacao }): ReactNode // fica em src/features/prototipo/components/, com textos e cores do README do design system
```

**Decisões**
- **Paleta:** só no protótipo. `layout.tsx` põe `data-prototipo` no `<html>` quando `modoDemo`, e `globals.css` redefine os tokens com os valores de `docs/design-system/tokens.css` para claro, escuro e a classe `dark` aninhada da entrada. Novos nomes, também no `@theme`: `grafite`, `azul-logo`, `vermelho-logo`, `link`, `acao-hover-texto`, `halo`. Fora do protótipo, `acao-hover-texto` vale o mesmo que `acao-texto` em `:root` e em `.dark`, e nada muda.
- **Faixa:** `FaixaPrototipo` fica no layout raiz, só em `modoDemo`, fora da impressão. "Recomeçar" pede confirmação com `<dialog>` nativo, "Recomeçar" e "Continuar aqui", e leva à entrada.
- **Entrada:** em `modoDemo`, `TelaEntrada` mostra `UsuariosTeste`, com três cartões e um botão "Entrar" em cada, conforme a prévia. Destinos: helena vai a `/mentor`; startup vai a `/jornada`. A marca e o título da aba passam a "Jornada Hard" só no protótipo. Outro usuário escolhido na mesma aba nunca vê o plano do anterior na store `usePlanStore` ou no cache do Query.
- **Dados iniciais:** marina sem perfil, sem trilha, documentos "nao-iniciado". Caio com perfil (Maré Clara, Fortaleza, sócio fundador), trilha "ideacao", plano em "ajustes" com um parecer, requisitos em "em-avaliacao" e levantamento em "em-preenchimento" com cinco das seis respostas. Datas relativas ao dia de hoje: prazo em 10 dias, parecer há 2 dias, envio ontem.
- **Planos:** gravados pelo formato atual, `criarce:plano:<id>`. O de Caio é completo: `verificarCompletude` devolve lista vazia. Partir de `scripts/criar-plano-exemplo.mjs` e adaptar à Maré Clara, um monitor de qualidade da água para pequenas pisciculturas. O de Marina é `planoPadrao("Horta Viva")`.
- **Personagem:** as imagens ainda não podem entrar no repositório público. Uma constante `IMAGENS_DO_IVO = false`, com comentário `shortcut:`, mantém só o hexágono `azul-logo`. Com `true`, usa `/personagem/ivo-<pose>.webp` por `caminhoPublico`, com `alt=""` e as medidas da prévia de `Personagem`. A fala é texto real, com "Ivo Criativo" acima e troca anunciada por região `aria-live="polite"`.
- **Topbar do plano:** em `modoDemo`, a barra é grafite com o fio azul e vermelho, o texto "Jornada Hard" e o link "Início" aponta para `/planos`, que a tarefa 2 transforma em Meus documentos.

**Testes que provam a tarefa:** cada ação da store, inclusive as recusadas; registro corrompido volta ao início; "Recomeçar" preserva `criarce:plano:demo-1`; o plano de Caio está completo; a entrada do protótipo mostra os três usuários e nenhum campo de senha; sem `modoDemo`, a entrada não os mostra.

- [ ] Testes, implementação, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` e o build com `GITHUB_PAGES=1`
- [ ] Commit `feat: base do protótipo navegável com usuários de teste`

### Tarefa 2: boas-vindas, trilha, mapa e Meus documentos

**Arquivos**
- Criar em `src/features/prototipo/components/`: `TelaBoasVindas.tsx`, `TelaTrilha.tsx`, `TelaMapa.tsx`, `TelaDocumentos.tsx`, com testes; `src/features/prototipo/fases.ts`; `src/components/ui/passos.tsx`, `cartao-escolha.tsx`, `cartao-fase.tsx`.
- Criar rotas em `src/app/jornada/`: `layout.demo.tsx` (guarda "startup"), `page.demo.tsx`, `boas-vindas/page.demo.tsx`, `trilha/page.demo.tsx`.
- Alterar `src/app/(dashboard)/planos/page.tsx`: em `modoDemo`, mostra `TelaDocumentos`; se a casca atual atrapalhar, `AppShell` cede lugar à `BarraJornada` nessa tela.

**Consome:** tudo da tarefa 1.

**Decisões**
- Fluxo da seção 5 da especificação, decidido no navegador: `/jornada` sem perfil leva às boas-vindas; sem trilha, à trilha; completa, mostra o mapa. As duas telas, já preenchidas, permitem editar.
- Boas-vindas: regras, limites e textos da seção 6.1, com react-hook-form e zod. A tela abre vazia, para que o visitante preencha. Enquanto digita o nome, a fala do Ivo muda.
- Trilha: seção 6.2. Mapa: tabela da seção 6.3; as fases com plano levam à primeira tela correspondente do plano da startup (`mercado`, `sumario`, `fofa`, `operacional`, `relatorio`) e chamam `iniciarPlano` ao abrir quando a situação for "nao-iniciado", exceto o relatório. Nenhuma fase aparece como atual ou concluída.
- Meus documentos: quatro cartões na ordem da prévia. A Lista de Compras fica em "Aguardando o mentor", sem botão. Ações por situação: "Começar", "Continuar", "Abrir", "Ver parecer", "Ver documento". Destinos: plano editável, `/planos/<id>/capa`; plano em avaliação, `/planos/<id>/relatorio`; demais, `/documentos/<tipo>`; ajustes e aceito, `/documentos/<tipo>/parecer`.
- A fala segue a prioridade: ajustes com prazo, em preenchimento, não iniciado. Com tudo em avaliação ou aceito, "Seus documentos estão em dia. Enquanto a mentoria avalia, você pode rever o mapa da jornada." O prazo aparece por extenso.

**Testes:** redirecionamentos do fluxo; validação e nome na fala; troca de trilha mantém respostas; 11 fases na ordem; ação, destino e fala por situação.

- [ ] Testes, implementação e as mesmas verificações da tarefa 1
- [ ] Commit `feat: boas-vindas, trilha, mapa e documentos no protótipo`

### Tarefa 3: preenchimento, envio, avaliação e parecer

**Arquivos**
- Criar em `src/features/prototipo/`: `secoes-documentos.ts`, `components/TelaPreenchimento.tsx`, `TelaEnvio.tsx`, `TelaParecer.tsx`, `TelaAvaliacoes.tsx`, `TelaAvaliar.tsx`, `FaixaDocumento.tsx`, com testes.
- Criar rotas: `src/app/documentos/layout.demo.tsx` (guarda "startup"), `src/app/documentos/[tipo]/page.demo.tsx`, `[tipo]/enviar/page.demo.tsx`, `[tipo]/parecer/page.demo.tsx`; `src/app/mentor/layout.demo.tsx` (guarda "mentor"), `src/app/mentor/page.demo.tsx`, `src/app/mentor/[documento]/page.demo.tsx`, com ids `<startup>-<tipo>`.
- Alterar `src/app/(dashboard)/planos/[id]/layout.tsx`: em `modoDemo`, guarda "startup", confere que o plano é da startup atual e envolve as telas com a faixa do documento.

**Consome:** tudo das tarefas 1 e 2.

```ts
// secoes-documentos.ts
export type SecaoDocumento = { campo: string; titulo: string; ajuda: string; exemploIa: string }
export const SECOES: Record<"requisitos" | "levantamento", readonly SecaoDocumento[]>
export type Falta = { nome: string; href: string }
export function oQueFalta(id: StartupId, tipo: TipoDocumento, jornada: Jornada, plano: BusinessPlan | null): Falta[]
```

**Decisões**
- Seções, seis por documento, da tabela 2.1 da especificação. Requisitos: objetivos, requisitos, entregas, escopo negativo, tarefas, aprovação. Levantamento: contexto, abordagens, dados, sugestões, pontos de atenção, o que pesquisar. Os `campo` são os mesmos dos dados iniciais da tarefa 1.
- Preenchimento: todas as seções em uma página, cada uma com âncora `#<campo>`, texto e "Sugerir com IA". A sugestão aparece em um painel com "Exemplo de sugestão da IA", editável, com "Aplicar" e "Descartar"; nada muda antes de "Aplicar". O Ivo mini aparece só na primeira seção sem resposta. Ação final: "Enviar ao mentor".
- Envio: com faltas, lista com um link por item e sem o botão de envio; sem faltas, a confirmação da prévia. O item do e-mail vira "Na versão final, você recebe um e-mail quando o parecer chegar. No protótipo, nenhum e-mail é enviado." Depois do envio, a mesma tela mostra "Documento enviado! Enquanto a avaliação acontece, você pode seguir em outro documento." e "Ver meus documentos". Para o plano, `oQueFalta` usa `verificarCompletude` e `ETAPAS`.
- Parecer: TelaAjustes ou TelaAceito, conforme o último parecer, com o histórico abaixo quando houver mais de um. "Fazer ajustes" leva ao documento.
- Faixa do documento, no topo das telas do plano: situação, "Meus documentos" e, quando editável, "Enviar ao mentor". Fora do estado editável, o conteúdo fica em `<fieldset disabled>`, com o aviso "Este documento está em avaliação. A edição volta quando o parecer chegar." ou "Este documento foi aceito e fica só para leitura." O relatório continua navegável e imprimível. Editar o plano muda "nao-iniciado" para "em-preenchimento".
- Mentora: lista de TelaAvaliacoes com os documentos já enviados, os "em-avaliacao" primeiro. Avaliar mostra o documento só para leitura (o relatório do plano, ou as respostas) e o FormularioParecer: nenhum resultado marcado no início, orientação obrigatória, prazo obrigatório e não anterior a hoje em "Ajustes solicitados". Depois do envio, volta à lista com confirmação. Documentos com parecer mostram o histórico, sem formulário. Documento não enviado não mostra conteúdo.

**Testes:** percurso completo por componentes (Marina preenche requisitos e envia, Helena pede ajustes, Marina reenvia, Helena aceita); faltas com links; sugestão descartada não altera o texto; validações do parecer; plano travado não aceita edição; plano de outra startup não abre.

- [ ] Testes, implementação e as mesmas verificações da tarefa 1
- [ ] Commit `feat: preenchimento, envio e parecer no protótipo`

### Tarefa 4: revisão independente

Conferir o diff inteiro com as restrições, os pontos de atenção e os critérios V1.1 a V1.7, E1 a E5, E7, E8, E11.1, M3 e M4. Achados com arquivo, linha e cenário. A correção volta a quem coordena.
