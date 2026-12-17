# Motor de cálculo

Cada fórmula do motor reproduz a planilha `reference/planilha/Plano-de-Negocios-2026.xlsx`, com origem `Aba!Célula`. As fórmulas completas estão em `reference/planilha/formulas/` (um `.txt` por aba, mais `nomes-definidos.txt`).

## Golden master

- Cenários de entrada: `reference/cenarios/{simples-servicos,presumido-industria,mei-comercio}.json` (célula `Aba!A1` para valor; datas em ISO `aaaa-mm-dd`, gravadas como serial do Excel).
- Saídas capturadas: `reference/cenarios/saidas.json` (intervalos expandidos célula a célula, mais nomes definidos).
- Fixtures: `src/engine/__tests__/fixtures/<cenario>.json`, geradas pelo Excel com `pwsh -File scripts/gerar-golden.ps1 -Cenario <cenario>`. Célula vazia ou fórmula que devolve `""` vira `null`; erro do Excel vira texto (`"#DIV/0!"`).
- Leitura nos testes: `celulas(fixture)` em `src/engine/__tests__/helpers/celulas.ts`; comparação com `expect(valor).toBeCloseTo(esperado, 2)`.
- Regenerar fórmulas: `python scripts/dump-formulas.py reference/planilha/Plano-de-Negocios-2026.xlsx reference/planilha/formulas`.
- Seleção de regime: `Tributos!C37` (MEI), `C38` (Simples), `C39` (Presumido), `C40` (Real) recebem `"X"`; os nomes `EEI`, `Esimples`, `Epresumido`, `Ereal` (em `Aliquotas!O42:O47`) passam a valer `"V"`. Atividades em `TributosSimples!B12:B23` (receita em `E12:E23`) definem `Eanexo3..5`, `Ecom`, `Eind`, `EVETADO`; ocupação do MEI em `TributosEI!B12`.

## Divergências reproduzidas (nunca corrigir no motor)

| Ponto | Origem | Comportamento reproduzido |
| --- | --- | --- |
| ICMS fixo do Paraná | `TributosPres!D11:D20` | Débito 18% sobre todas as vendas de produtos, crédito 12% sobre o CMV. |
| Limite do MEI R$ 81 mil | `Aliquotas!P70` (`LimiteEI`) | Acima do limite, `Tributos!C11` vira texto e o MEI fica fora. |
| Tabelas antigas do Simples e encargos fixos | `Aliquotas`, `Calculo Encargos` | Alíquotas e faixas usadas como estão; sem CBS/IBS. |
| Datas da Sazonalidade | `Sazonalidade!D9:N9` (+31), `Sazonalidade2..5` (+30) | Soma de dias fixa, não meses de calendário. |
| Anos 2 a 5 sem crescimento | `Sazonalidade2..5!C10` | Receita do DRE vezes o mesmo índice sazonal do ano 1. |
| `Comissões.Total` em `MaodeObra!D20` | nome definido para `OutrosCVs!E22` | O nome resolve no Excel; a linha 20 fica fora de `MaodeObra!G21` e de `Folha`. |
| Faixa do Lucro Real R$ 240 mil | `ImpostoDetalhado!F27`, `F31`, `Aliquotas!G230` | Faixa anual comparada com a base mensal. |
| Anexo V do Simples | `Aliquotas!Q20:Q32` | `INDIRECT("Tab5030")` aponta para nome inexistente (`_Tab5030`) e daria `#REF!`. |
| Lucro Presumido de serviço com coluna 3 | `ImpostoDetalhado!H4:K15`, `TabPres` | Atividades com `Coluna = 3` leem a coluna vazia `D` de `TabPres` e dão IRPJ/CSLL/PIS/COFINS zero. |

## Investimento fixo e prazos

A preencher na task do módulo.

## Faturamento

A preencher na task do módulo.

## Mão de obra, custos fixos e custos variáveis

A preencher na task do módulo.

## Tributos

A preencher na task do módulo.

## Financiamento

A preencher na task do módulo.

## DRE

A preencher na task do módulo.

## Sazonalidade e projeção de 5 anos

A preencher na task do módulo.

## Indicadores

A preencher na task do módulo.
