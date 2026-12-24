---
name: alinhar-design-system
description: Use quando for tomar qualquer decisão de desenvolvimento da Jornada Hard, como tela, texto, cor, fluxo, API, dados, erro ou biblioteca, e quando o usuário pedir uma funcionalidade nova ou mudar uma regra, mesmo com pressa ou em ajustes pequenos.
---

# Alinhar com o design system

O design system "Jornada Hard", artefato do Claude que pertence ao usuário, é a proposta aprovada do produto. **Toda decisão passa por ele antes do código, e o usuário sempre recebe o resultado dessa comparação.**

## 1. Compare e alerte

Leia os pontos do design system que a decisão toca. Antes de editar código, envie ao usuário:

> **Alinhamento com a proposta:** Alinhado, Amplia ou Diverge
> **Decisão:** o que será feito, em uma frase
> **Referência:** arquivo e regra, história (E7) ou requisito (RF52)
> **Efeito:** o que muda no design system, ou "nenhum"

| Resultado | Quando | Próximo passo |
|---|---|---|
| Alinhado | O design system já prevê | Seção 3 |
| Amplia | O design system não trata do assunto, ou o usuário pediu algo novo | Seção 2 |
| Diverge | Contraria uma regra escrita | Mostre a regra e uma alternativa, e aguarde. Se o usuário mantiver o pedido, seção 2 |

Repita o alerta quando uma decisão nova surgir durante a implementação. Se ela for Alinhada, siga com a execução já escolhida.

## 2. Atualize o design system antes do código

O usuário já autorizou esta atualização: faça-a sem pedir de novo. Percorra todos os pontos e registre "alterado" ou "sem impacto" em cada um:

| Ponto | O que conferir |
|---|---|
| `README.md` | Voz, cores, situações, regras do Ivo, situação dos componentes |
| `01-blueprint.md` | Etapa, tela, bastidores, momento de cuidado, entrega |
| `02-historias-de-usuario.md` | História e critérios numerados |
| `03-levantamento-de-requisitos.md` | Funcionalidade, requisitos, origem, entrega, totais |
| `tokens.json` | Token novo ou alterado |
| `components/` | Componente ou tela, com prévia nos dois temas e em 360 px |
| `docs/superpowers/specs/`, no repositório | Especificação vigente |
| `docs/design-system/`, no repositório | Cópia versionada do artefato, gerada por `node scripts/copiar-design-system.mjs <pasta project/>` e salva no Git |

- Códigos novos continuam a numeração. Os existentes não mudam, porque outros textos os citam.
- Decisão que só o usuário pode tomar entra em "Decisões em aberto".
- Entregue ao usuário a tabela com o resultado de cada ponto.

**Como atualizar o artefato:** localize-o com `list_artifacts` (título "Jornada Hard"), confira a versão com `get_artifact`, leia com `list_files` e `read_file`, e grave com `publish_files` em modo `patch`, só com os arquivos alterados. Atualize `lastChange` em `design-system.json`. Preserve edições feitas pelo usuário. Não grave `tokens.css`, `api/` nem `manifest.json`. Se `read` for diferente de `owner`, outras pessoas veem o artefato: pergunte antes de gravar.

Se o artefato estiver indisponível, avise e aguarde. O código espera a atualização.

## 3. Sugira subagentes para a execução

Uma vez por tarefa, seja o resultado Alinhado, Amplia ou Diverge já resolvido, termine a mensagem com a divisão proposta e a pergunta:

> **Execução sugerida:** subagente 1, [tarefa e arquivos]; subagente 2, [tarefa e arquivos]; revisão, [o que conferir com o design system].
> Posso executar com esses subagentes, ou prefere que eu faça tudo nesta conversa?

A escolha é do usuário: abra subagentes depois do "sim". Para uma tarefa pequena, sugira um que implementa e um que revisa. Cada subagente recebe os trechos do design system que valem para a sua parte. Dois subagentes não editam os mesmos arquivos ao mesmo tempo.

Ao terminar, compare o resultado com o design system e informe o alinhamento final.

## Desculpas comuns

| Desculpa | Realidade |
|---|---|
| "O artefato é do usuário, só ofereço no final" | A atualização já está autorizada e vem antes do código. |
| "Não é interface, então não toca o design system" | Ele também guarda blueprint, histórias e requisitos. API, dados e avisos passam por ele. |
| "O usuário tem pressa e disse para já implementar" | A pressa reduz o escopo da entrega. A ordem permanece. |
| "Ele delegou a decisão a mim" | Delegar a escolha não dispensa o alerta nem o registro. |
| "Segui as cores e o tom, então está alinhado" | Alinhamento é declarado ao usuário, com referência. |
| "É pequeno, não vale um subagente" | A sugestão é sempre feita. Quem dispensa é o usuário. |
