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

Código: `src/engine/investimento.ts`.

| Id | Origem | Regra |
| --- | --- | --- |
| C-INV-01 | `InvestFixo!D9`, `D11`, `D22`, `D33`, `D44`, `D46`, `D50` | Total de cada grupo (construções, máquinas, móveis, computadores, franquia, veículos, outros): soma dos itens. |
| C-INV-02 | `InvestFixo!D61` | Investimento fixo total: soma dos sete grupos. |
| C-INV-03 | `InvestFixo!F51:F60`, `F50` | Depreciação anual do item de "Outros": valor x taxa do item. |
| C-INV-04 | `InvestFixo!E61` | Depreciação mensal: `(D9*E9 + D11*E11 + D22*E22 + D33*E33 + D44*E44 + D46*E46 + F50) / 12`. Inclui a franquia (`D44*E44`). |
| C-INV-05 | `CustoFixo!D20` | Depreciação do custo fixo: igual a C-INV-04 sem o termo da franquia. Divergência interna da planilha, reproduzida (`depreciacaoCustoFixo`). Só aparece se a taxa da franquia for diferente de 0 (padrão 0). |
| C-INV-06 | `PrazosEstoques!D12`, `D18` | Prazo médio de venda e de compra: `dias x percentual / 100` (percentuais em 0 a 100). |
| C-INV-07 | `Indicadores!F40`, `C10` | Capital de giro pelo ciclo financeiro (padrão, `G40 = "X"`): `max(0, (receita / DiasUteis) * (D12 + estoque em dias - D18))`, com receita = `Faturamento*(C10/100) + Faturamento*(C11/100)` (`DRE!E10`). |
| C-INV-08 | `Indicadores!F41`, `C10` | Capital de giro pelo saldo do balanço (`capitalGiro = SALDO_BALANCO`): `max(0, DRE!E12 + estoque inicial - (DRE!E14 + DRE!E26) * (C17/100))`. Os totais do DRE entram pelo 2º parâmetro de `calcularInvestimento`; sem ele valem 0. |
| C-INV-09 | `Indicadores!C9`, `C11`, nome `InvestimentoTotal` | Investimento total: `D61 + PrazosEstoques!C25 + capital de giro`. O nome `InvestimentoTotal` inclui o capital de giro. |

## Faturamento

Código: `src/engine/faturamento.ts`.

| Id | Origem | Regra |
| --- | --- | --- |
| C-FAT-01 | `Faturamento!E19:E119`, `D120` (nome `CMV`) | CMV: soma de `custo unitário x quantidade` dos 101 produtos. |
| C-FAT-02 | `Faturamento!G19:G119`, `G120`, `F9` | Faturamento de produtos: soma de `quantidade x preço`. |
| C-FAT-03 | `Faturamento!E128:E191`, `D192` (nome `CDS`) | Custo direto dos serviços: soma de `custo unitário x quantidade` dos 64 serviços. |
| C-FAT-04 | `Faturamento!G128:G191`, `G192`, `F10` | Faturamento de serviços: soma de `quantidade x preço`. |
| C-FAT-05 | `Faturamento!F11` (nome `Faturamento`) | Faturamento mensal total: `F9 + F10`. `G9` e `G10` (participações) ficam para a Task do DRE, com razão `null` quando o total é 0. |

## Mão de obra, custos fixos e custos variáveis

Código: `src/engine/encargos.ts` (pessoal e encargos), `src/engine/custos.ts`, flags do regime em `src/engine/tabelas/atividades.ts`.

| Id | Origem | Regra |
| --- | --- | --- |
| C-PES-01 | `MaodeObra!E9` | Alíquota de encargos: `ALIQUOTAMO` (`Calculo Encargos!C118`) se diferente de 0; senão, Simples ou MEI com anexo IV ou V usa `AliquotaMOIV` (C112), Simples ou MEI nos demais anexos usa `AliquotaMOSimples` (C75), qualquer outro regime usa `AliquotaMOPres` (C39). Alíquota manual 0 equivale a vazia. |
| C-PES-02 | `Calculo Encargos!C39`, `C75`, `C112` | Totais das três tabelas: encargos mensais + provisões (0,263) + passivo trabalhista (0,0324). Presumido 0,6634; Simples I a III 0,3754 (só FGTS 8%); Simples IV e V 0,6054 (INSS 20%, FGTS 8%, acidente 3%). |
| C-PES-03 | `MaodeObra!D21` (nome `Folha`) | Folha sem encargos: `soma(quantidade x salário)`. |
| C-PES-04 | `MaodeObra!F21` | Encargos: `soma(quantidade x salário x alíquota)`. |
| C-PES-05 | `MaodeObra!G9:G19`, `G21` | Mão de obra com encargos: `soma((salário + salário x alíquota) x quantidade)`. |
| C-PES-06 | `MaodeObra!D20`, `G20` | Linha de comissões (`Comissões.Total` = `OutrosCVs!E22`): calculada na planilha, mas fora de `G21` e de `Folha`. Não entra em `calcularPessoal`. |
| C-PES-07 | `CustoFixo!D10`, nome `ProLabore` | Pró-labore com INSS: `MaodeObra!C25 x (1 + C26)`. `proLabore` é o valor bruto (`C25`), `proLaboreComInss` é `D10`. |
| C-CF-01 | `CustoFixo!D9` | Mão de obra + encargos: `MaodeObra!G21`. |
| C-CF-02 | `CustoFixo!D11:D19`, `D21:D25` | Valores informados (água a propaganda, manutenção a selos). |
| C-CF-03 | `CustoFixo!D20` | Depreciação mensal, ver C-INV-05. |
| C-CF-04 | `CustoFixo!D26`, `D27:D61` | Outros custos fixos: soma das 35 linhas. |
| C-CF-05 | `CustoFixo!D62` | Total de custos fixos: `soma(D9:D26)`. |
| C-CV-01 | `OutrosCVs!E12:E21`, `E22` (nome `Comissões.Total`) | Comissões: `soma(fração do faturamento x faturamento x % de comissão)`. |
| C-CV-02 | `OutrosCVs!E27:E34`, `E35` | Cartões: mesma regra de C-CV-01. |
| C-CV-03 | `OutrosCVs!B38`, `DRE!E19` | Inadimplência: `B38 x faturamento` (receita do `DRE!E10`). |
| C-CV-04 | `OutrosCVs!C44:C53`, `C54` | Outros custos variáveis: soma dos valores informados. |
| C-REG-01 | `Aliquotas!O36:O47`, `O3:P34` | Flags do regime: `esimples`, `eei`, `epresumido`, `ereal` vêm do tipo escolhido; `eanexo3`, `eanexo4`, `eanexo5`, `eind` (anexo 2), `ecom` (anexo 1), `evetado` vêm das atividades de `TributosSimples!B12:B23`, em qualquer regime. `Eanexo5` também testa o anexo 6 na planilha, que nenhuma atividade usa. |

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
