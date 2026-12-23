# Motor de cálculo

Cada fórmula do motor reproduz a planilha `reference/planilha/Plano-de-Negocios-2026.xlsx`, com origem `Aba!Célula`, salvo as exceções listadas em "Exceções corrigidas no motor". As fórmulas completas estão em `reference/planilha/formulas/` (um `.txt` por aba, mais `nomes-definidos.txt`).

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
| Lucro Presumido de serviço com coluna 3 | `ImpostoDetalhado!H4:K15`, `TabPres` | Atividades com `Coluna = 3` leem a coluna vazia `D` de `TabPres` e dão IRPJ/CSLL/PIS/COFINS zero. |

## Exceções corrigidas no motor

| Ponto | Origem | Decisão |
| --- | --- | --- |
| Anexo V do Simples | `Aliquotas!Q20:Q32` | A planilha dá `#REF!`, pois `INDIRECT("Tab5030")` aponta para nome inexistente (`_Tab5030`). Em 2026-12-20 o responsável pelo projeto decidiu calcular pela regra vigente da LC 123/2006 (C-TRB-04). Reproduzir o erro deixava o imposto zerado na DRE, e as tabelas que a planilha pretendia ler foram substituídas em 2018. Nenhum golden cobre esse ponto: os testes são derivados à mão. |
| Ano-calendário dos tributos | sem equivalente na planilha | A planilha não tem ano nos tributos. Desde 2026-12-23 o motor usa as tabelas da lei vigentes no ano de cada mês, e a sazonalidade recebe a diferença (C-TRB-14 e C-SAZ-03; issue #42). |
| 6ª faixa do Simples em 2027 e 2028 | sem equivalente na planilha | Desde 2026-12-23 o motor aplica a redução de 0,1 ponto da LC 214/2025 às atividades que a planilha põe no anexo V. As demais seguem as tabelas da planilha (C-TRB-16; issue #43). |
| Fator r | `Aliquotas!O45` (`CalcR`) | Desde 2026-12-23 o motor soma ao fator r a contribuição patronal de dentro do DAS (C-TRB-15; issue #44) e a média de 13º e férias (C-TRB-17; issue #45). |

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
| C-PES-01 | `MaodeObra!E9` | Alíquota de encargos: `ALIQUOTAMO` (`Calculo Encargos!C118`) se diferente de 0; senão, Simples com anexo IV (inclusive vigilância e limpeza, ver C-TRB-04) ou MEI com anexo IV ou V usa `AliquotaMOIV` (C112), Simples ou MEI nos demais casos usa `AliquotaMOSimples` (C75), qualquer outro regime usa `AliquotaMOPres` (C39). Alíquota manual 0 equivale a vazia. |
| C-PES-02 | `Calculo Encargos!C39`, `C75`, `C112` | Totais das três tabelas: encargos mensais + provisões (0,263) + passivo trabalhista (0,0324). Presumido 0,6634; Simples I a III e V 0,3754 (só FGTS 8%); Simples IV 0,6054 (INSS 20%, FGTS 8%, acidente 3%). |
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
| C-REG-01 | `Aliquotas!O37:O44`, `O46`, `O47`, `O3:P34` | Flags do regime: `esimples`, `eei`, `epresumido`, `ereal` vêm do tipo escolhido; `eanexo3`, `eanexo4`, `eanexo5`, `eind` (anexo 2), `ecom` (anexo 1), `evetado` vêm das atividades de `TributosSimples!B12:B23`, em qualquer regime. `Eanexo5` também testa o anexo 6 na planilha, que nenhuma atividade usa. `O45` é `CalcR`; `O36` ("indústria e comércio") não é lido por nenhuma fórmula portada. |

## Tributos

Código: `src/engine/tributos.ts` (`calcularTributos`), tabelas em `src/engine/tabelas/aliquotas.ts` (`TABELAS_ALIQUOTAS`), `src/engine/tabelas/atividades.ts` (colunas `Tabela` e `Coluna` de `Atividades`) e `src/engine/tabelas/ocupacoes-mei.ts` (tabela `EI`, gerada por `node scripts/gerar-ocupacoes-mei.mjs`).

Base (`BaseTributos`): `Faturamento`, `Faturamento!F9` (vendas de produtos), `CMV`, `CDS`, `Folha`, `ProLabore` (`CustoFixo!D10`, já com INSS), `CustoFixo!D62` e `Financ.Parcela`. `Rbruta = Faturamento x 12`.

Coluna vetada: quando `Tributos!x11` mostra texto (veto), a coluna inteira vira `{ vetado: true, motivo }` com o texto exato. Na planilha as linhas 19, 20 e 33 dessa coluna ignoram o texto (`SUM`) e a linha 31 continua calculada; o motor não expõe esses números.

| Id | Origem | Regra |
| --- | --- | --- |
| C-TRB-01 | `Tributos!C11`, `ImpostoDetalhado!C38`, `Aliquotas!O64:P70`, `O79:T559` | MEI: `Rbruta > LimiteEI` (R$ 81.000, limite antigo) dá o texto "FATURAMENTO EXCEDE O PERMITIDO ... R$ 81.000,00 AO ANO". Senão, DAS = `EI.Valores` da classe da ocupação (`COM` 48,70, `IND` 48,70, `SERV` 52,70), com busca exata sem distinção de maiúsculas. Ocupação fora de `EI` (inclusive "EMPRESA VETADA AO EI", linha 560, fora do intervalo) dá "Atividade Vetada". `ecombinado` (`TributosEI!C14`, valor 53,70) não está no modelo de domínio e nunca é aplicado. |
| C-TRB-02 | `Tributos!C23:C33`, `Aliquotas!A209`, `A210` | Encargos do MEI leem `A209`/`A210`, células vazias: todos 0. `C33 = SUM(C11)`: total geral é só o DAS. |
| C-TRB-03 | `Tributos!E11`, `ImpostoDetalhado!E4:F16` | Simples: `Rbruta > LimiteSimples` dá "FATURAMENTO EXCEDE O PERMITIDO ... R$ 4.800.000,00 AO ANO"; depois, `EVETADO` dá "Atividade Vetada"; senão, DAS = soma por atividade de `receita x alíquota - dedução / 12`, com a faixa de `Rbruta` (`VLOOKUP` aproximado) na tabela do anexo. A dedução inteira é subtraída em cada atividade, não rateada. |
| C-TRB-04 | `Aliquotas!Q20:Q32`, `O45` (`CalcR`); LC 123/2006, arts. 13 e 18 | Anexo V, exceção à planilha. Nela o `INDIRECT` recebe "Tab5030", "Tab5040", "Tab5030035" ou "Tab5035040", que não são nomes definidos, e o `VLOOKUP` dá `#REF!`. O motor usa `anexosLc123DoAno`: fator r = (`Folha` x 10/9 x 1,08 + pró-labore bruto + CPP do DAS) / `Faturamento` (C-TRB-15 e C-TRB-17); a partir de 28% vale o Anexo III, abaixo o Anexo V (§§ 5º-J, 5º-M e 24). DAS = `receita x (alíquota - dedução / Rbruta)` (§ 1º-A), com a dedução proporcional à receita da atividade. Vigilância, limpeza e conservação usam o Anexo IV (§ 5º-C, VI); transporte de carga usa o Anexo III, aproximação que não troca a parcela de ISS pela de ICMS (§ 5º-E). Simplificação: o fator r usa o mês informado no lugar dos 12 meses anteriores. A [Resolução CGSN 190/2026](https://www.normaslegais.com.br/legislacao/Resolucao-cgsn-190-2026.htm), com efeitos a partir de 1º/01/2027, ainda não é aplicada (issue #79): ela fixa o fator r dos dois primeiros meses de atividade em 0,28 e, depois, usa os 12 meses antecedentes ao mês anterior ao de apuração. Em 2027 e 2028 a 6ª faixa cai 0,1 ponto (C-TRB-16). Fontes: [LC 123/2006](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm), [Resolução CGSN 140/2018, arts. 25 e 26](https://normas.receita.fazenda.gov.br/sijut2consulta/link.action?idAto=92278) e [anexos da LC 214/2025](https://www2.camara.leg.br/legin/fed/leicom/2025/leicomplementar-214-16-janeiro-2025-796905-anexo-pl.pdf), consultadas em 2026-12-20. |
| C-TRB-05 | `Tributos!E23:E31` | Encargos do Simples: INSS `(Folha + ProLabore) x 20%` e acidente `Folha x 3%` só com anexo IV ou vigilância e limpeza (na planilha, também no anexo V; pela LC 123/2006, art. 13, VI, a contribuição patronal já está no DAS); FGTS `Folha x 8%` (0 se vetado); demais 0. |
| C-TRB-06 | `ImpostoDetalhado!H4:K16`, `TabPres`, `Aliquotas!R3:R34` | Presumido: IRPJ, CSLL, COFINS e PIS = soma de `receita da atividade x TabPres[coluna]`. Coluna 2 para anexos I e II e transporte intermunicipal; 3 (coluna `D` vazia, alíquota 0) para o anexo III; 4 para anexos IV, V e vetado; 5 para montadoras de estandes. |
| C-TRB-07 | `ImpostoDetalhado!L4:L16`, `TributosPres!B38` | ISS: `receita x ISS` (padrão 5%) para toda atividade exceto Comércio, Indústria, Locação de bens móveis e Transporte intermunicipal. Fora de Presumido/Real o modelo não guarda a alíquota e usa 5%. |
| C-TRB-08 | `TributosPres!E11:E23`, `Tributos!G16` | ICMS do Paraná: débito 18% sobre `Faturamento!F9` (mais 12% Sul/Sudeste e 7% Norte/Nordeste informados), crédito 12% sobre o CMV (mais 12% e 17% das compras informadas). `G16 = max(0, E23)`. |
| C-TRB-09 | `TributosPres!E28:E33`, `Tributos!G15` | IPI: `8% x F9 - 8% x CMV`, com piso 0, só quando há atividade de indústria (`Eind`). |
| C-TRB-10 | `Tributos!G23:G31`, `I23:I31`, `Aliquotas!C204:C211` | Encargos de Presumido e Real: INSS `(Folha + ProLabore) x 20%`; SESI 1,5%, SENAI 1%, SEBRAE 0,6%, INCRA 0,2%, FGTS 8%, acidente 3% e salário-educação 2,5% sobre a `Folha`. |
| C-TRB-11 | `ImpostoDetalhado!F23:F31`, `H23:I24`, `TributosReal!E10:E25`, `Tributos!I11:I17` | Lucro Real: base `F26 = soma das receitas das atividades - (CustoFixo!D62 + CDT + Financ.Parcela + PIS e COFINS não cumulativos + ICMS e IPI devidos sem piso)`. PIS/COFINS não cumulativos: `max(0, (Faturamento - (D62 + CDT + ICMS + IPI)) x 1,65% / 7,6%)`. Faixa de R$ 240 mil (anual na lei) comparada com a base mensal: acima de 240.001, IRPJ 25% e CSLL 19% só sobre o excedente; até ela, 15% e 9% sobre a base; base negativa dá `""` no Excel e 0 no motor. COFINS (7,6%) e PIS (1,65%) da coluna incidem sobre a soma das receitas das atividades, sem crédito. IPI, ICMS e ISS iguais aos do Presumido. |
| C-TRB-12 | `DRE!E16`, `E17`, `E18`, `E52`, `E53` | `dre.federais`: MEI `C11`, Simples `E19`, Presumido `G13:G15`, Real `I13:I15`. `icms`/`iss`: `G16`/`G17` fora de MEI e Simples. `irpj`/`csll`: 0 em MEI e Simples, `G11`/`G12` no Presumido, `I11`/`I12` no Real. Regime escolhido vetado vale 0 (no Excel, texto ignorado pelo `SUM` do `E14`). `DRE!D16:D18` (percentual manual) não está no modelo. |
| C-TRB-13 | `Tributos!x19`, `x20`, `x31`, `x33` | Totais: impostos `SUM(x11:x17)`; percentual `x19 / Faturamento` (`null` com faturamento 0); encargos `SUM(x23:x30)`; total geral `x19 + x31` (MEI: só `C11`). |
| C-TRB-14 | sem equivalente na planilha | Ano-calendário: `calcularTributos` recebe o ano de cada um dos 60 meses (`anosDosMeses`), contado em meses de calendário a partir de `Capa!I28`, e não pelas datas de C-SAZ-10, que desviam. `anexosLc123DoAno` escolhe a tabela vigente no ano. O simulador e a DRE usam o ano do primeiro mês; `federaisPorMes` leva à sazonalidade o valor de cada mês. |
| C-TRB-15 | sem equivalente na planilha; LC 123/2006, art. 18, § 24, e anexos I a V | CPP (contribuição patronal) do DAS no fator r: soma por atividade de `receita x alíquota efetiva x repartição da CPP` do anexo e da faixa (`cppLc123DoAno`; Anexo IV é 0). Usa as faixas da lei, não as deslocadas da planilha (C-TRB-03). Na 5ª faixa do Anexo III, com alíquota efetiva acima de 14,92537%, a CPP é `(alíquota efetiva - 5%) x 65,26%`, pelo limite do ISS (de 2029 em diante, ver C-TRB-16). O anexo depende do fator r, que depende da CPP: a CPP é calculada com as atividades do fator r no Anexo III, que só vale se a razão chegar a 28% assim. Na 5ª faixa os dois anexos podem se sustentar, cada um com a própria CPP, porque a do III é maior: com 300 mil por mês e pró-labore entre cerca de R$ 59.508 e R$ 68.778, a razão chega a 28% com a CPP do III (24.492,08) e não chega com a do V (15.222,26). Nesse caso o motor escolhe o III. Com faturamento 0 a CPP é 0. Critério do projeto: a lei usa a CPP recolhida nos 12 meses anteriores, que o plano não tem. Simplificação: a CPP paga fora do DAS, quando há também atividade do Anexo IV, não entra (issue #81). Fonte: [LC 155/2016](https://www2.camara.leg.br/legin/fed/leicom/2016/leicomplementar-155-27-outubro-2016-783850-normaatualizada-pl.html), consultada em 2026-12-23. |
| C-TRB-16 | sem equivalente na planilha; LC 214/2025, art. 519 e anexos XVIII a XXII, com a LC 227/2026 | 6ª faixa do Simples (receita anual acima de R$ 3,6 milhões) em 2027 e 2028: a alíquota cai 0,1 ponto (Anexo I 18,9%, II 29,9%, III 32,9%, IV 32,9%, V 30,4%). As deduções e as demais faixas não mudam. A partir de 2029 voltam as alíquotas de 2026 (19%, 30%, 33%, 33% e 30,5%). A CPP da 6ª faixa também muda só em 2027 e 2028: I 42,34%, II 23,59%, III 30,58%, V 29,58%; antes e depois, 42,1%, 23,5%, 30,5% e 29,5%. Na 5ª faixa do Anexo III acima de 14,92537%, a CPP segue o teto do ISS do ano: `(efetiva - 5%) x 65,26%` até 2028, `(efetiva - 4,5%) x 62,13%` em 2029, `(efetiva - 4%) x 59,29%` em 2030, `(efetiva - 3,5%) x 56,69%` em 2031, `(efetiva - 3%) x 54,32%` em 2032 (redação da LC 227/2026) e, sem ISS a partir de 2033, `efetiva x 43,4%`. Alcance: o DAS das atividades que a planilha põe no anexo V e a CPP do fator r de todas. O DAS das atividades com tabela da planilha (`Tab1Com` a `Tab4Serv`, C-TRB-03) não muda: nela as faixas estão deslocadas, a 6ª linha começa em R$ 4.800.000,01, acima de `LimiteSimples`, e nunca é lida. Entre R$ 3,6 e 4,8 milhões a planilha usa a alíquota da 5ª faixa da lei, à qual a redução não se aplica; aplicá-la exigiria corrigir as faixas, divergência que o motor reproduz (issue #78). Fontes: [LC 214/2025](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm) e [LC 227/2026](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp227.htm), consultadas em 2026-12-23. |
| C-TRB-17 | sem equivalente na planilha; Resolução CGSN 140/2018, art. 26, §§ 1º e 2º | 13º e férias no fator r: `Folha x (1 + 1/12 + 1/36) = Folha x 10/9`. `Folha` (C-PES-03) é só quantidade x salário; as provisões de C-PES-02 ficam nos encargos e não entram no fator r, então nada é contado duas vezes. O 13º soma 1/12 ao mês (art. 26, § 2º, II, manda agregá-lo à folha). Férias gozadas somam só o terço, 1/3 de 1/12: o salário desse mês já é uma das 12 folhas do ano (CLT, art. 129). O terço entra porque a folha é a base da contribuição do art. 22, I, da Lei 8.212/1991, e o STF decidiu que ela incide sobre o terço (Tema 985). O FGTS de 8% incide sobre salário, 13º e terço (Lei 8.036/1990, art. 15 e § 6º). O pró-labore não gera 13º nem férias. Critério do projeto: usa a média de um ano completo desde o primeiro mês. Pela lei vale o que foi pago nos 12 meses anteriores; no primeiro ano, antes de 13º e férias serem pagos, o motor pode indicar o Anexo III perto de 28% (issue #80). A Resolução CGSN 190/2026, que muda esse período a partir de 2027, não é aplicada (C-TRB-04; issue #79). Férias indenizadas e abono pecuniário não entram. O valor só afeta a escolha do anexo, não os encargos de C-TRB-05. Fontes: Resolução CGSN 140/2018 ([oficial](https://normas.receita.fazenda.gov.br/sijut2consulta/link.action?idAto=92278); texto lido na [cópia compilada](https://guiatributario.net/wp-content/uploads/2026/08/resolucao140.pdf)), [Lei 8.212/1991](https://www2.camara.leg.br/legin/fed/lei/1991/lei-8212-24-julho-1991-363647-normaatualizada-pl.html), [Lei 8.620/1993, art. 7º](https://www2.camara.leg.br/legin/fed/lei/1993/lei-8620-5-janeiro-1993-363190-normaatualizada-pl.pdf), [Lei 8.036/1990](https://www2.camara.leg.br/legin/fed/lei/1990/lei-8036-11-maio-1990-365155-normaatualizada-pl.html), [CLT](https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452.htm) e [Parecer SEI 784/2026 da PGFN, sobre o Tema 985](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/legislacao/decisoes-vinculantes-do-stf-e-do-stj-repercussao-geral-e-recursos-repetitivos/arquivos-e-imagens/parecer-sei-no-784-2026-pgfn.pdf), consultadas em 2026-12-23. |

Nota (C-TRB-03, 06, 07 e 11): Simples, Presumido e Real calculam sobre `regimeTributario.atividades[].receitaMensal`, não sobre o faturamento do plano (`Faturamento!F9`). Se a soma das atividades diferir do faturamento, os tributos desses regimes usam a soma das atividades e o motor não avisa (como a planilha). A tela Tributos mostra um aviso nesse caso, com o botão "Usar o faturamento", que reparte o faturamento entre as atividades na proporção da receita atual (a primeira atividade recebe tudo se todas forem zero; sem atividades cria uma de Comércio). O motor não muda.

## Financiamento

Código: `src/engine/financiamento.ts` (`calcularFinanciamento`, `pmt`). Horizonte fixo de 60 meses (`Plan1!B:BI`).

| Id | Origem | Regra |
| --- | --- | --- |
| C-FIN-01 | `Financiamento!C14` | IOF = `iof` (1,5%) x valor do financiamento 1. Sem tarifas nem juros. |
| C-FIN-02 | PMT do Excel | `pmt(taxa, n, vp) = vp x taxa / (1 - (1 + taxa)^-n)`, parcela positiva. Taxa 0 dá `vp / n` (como o Excel); `n <= 0` dá 0 (o Excel devolveria valor sem sentido ou erro). |
| C-FIN-03 | `Financiamento!C17` | Parcela do financiamento 1 = `pmt(juros, prazo - carência, valor + IOF + tarifas)`. O prazo inclui a carência; com carência 0 a fórmula é a mesma. Sem valor informado (vazio ou 0) a parcela é 0. Carência maior ou igual ao prazo dá parcela 0. |
| C-FIN-04 | `Financiamento!C21:C80` | Juros do mês 1 = valor x juros (sem IOF e tarifas, inconsistência da planilha reproduzida); mês 2 em diante = saldo anterior x juros. Durante a carência o saldo não cai, mas os juros são cobrados e pagos. |
| C-FIN-05 | `Financiamento!D21:D80` | Amortização = parcela - juros quando `carência < mês <= prazo`; senão 0. |
| C-FIN-06 | `Financiamento!E21:E80` | Prestação = juros + amortização. |
| C-FIN-07 | `Financiamento!F21:F80` | Saldo = `max(0, saldo anterior - amortização)`; o saldo inicial é valor + IOF + tarifas. |
| C-FIN-08 | `Financiamento!C90`, `C101` | Fin 2 e Fin 3: `pmt(juros, prazo, valor + tarifas)`, sem carência nem IOF; sem valor, 0. |
| C-FIN-09 | `Financiamento!C109` | "Outros financiamentos": a parcela é digitada, não calculada. |
| C-FIN-10 | `Plan1!B4:BI8` | Mês `m`: financiamento 1 = prestação da tabela (`Financiamento!E21:E80`); Fin 2 e Fin 3 = parcela se `prazo >= m`, senão 0; Outros = parcela em todos os 60 meses; total = soma das quatro linhas. |
| C-FIN-11 | `Financiamento!C113`, nome `Financ.total` | Total financiado = valor 1 + valor Fin 2 + valor Fin 3 + valor Outros. Não inclui IOF nem tarifas. |
| C-FIN-12 | `Financiamento!C115`, nome `Financ.Parcela`, `DRE!E49` | Parcela total = `C17 + C90 + C101 + C109`. `DRE!E49 = IF(Financ.Parcela>0, Financ.Parcela, 0)`. O motor expõe esse valor como `parcelaDre`, e é o mesmo que a base do Lucro Real (`parcelaFinanciamento`, C-TRB-11) usa. Não é a parcela mensal média de `Plan1`: a parcela cheia do financiamento 1 entra mesmo durante a carência. |

## DRE

Implementação em `src/engine/dre.ts` (`calcularDre`). Coluna F de cada linha = valor / `DRE!E10`, `null` com receita zero.

| Id | Origem | Regra |
| --- | --- | --- |
| C-DRE-01 | `DRE!E11`, `E12`, `E10` | Vendas à vista = `Faturamento x PrazosEstoques!C10/100` (`C10 = 100 - C11`); a prazo = `Faturamento x C11/100`. Receita = soma das duas (0 a 100 em unidades de percentual). |
| C-DRE-02 | `DRE!E15` | Custo da mercadoria e do serviço = `CMV + CDS`. |
| C-DRE-03 | `DRE!E16`, `E17`, `E18` | Impostos federais, ICMS e ISS vêm do regime escolhido (`Tributos.dre`). Os percentuais manuais `DRE!D16:D18` não existem no modelo de domínio e não são reproduzidos: vale sempre o valor do regime. Célula `""` do Excel vale 0. |
| C-DRE-04 | `DRE!E19`, `E20`, `E21`, `E22` | Inadimplência = `OutrosCVs!B38 x receita`; comissões, cartões e outros vêm de `calcularOutrosCustosVariaveis`. |
| C-DRE-05 | `DRE!E14`, `F14` | Custos variáveis = soma de `E15:E22`. `F14 = E14 / E10` (`null` com receita zero). |
| C-DRE-06 | `DRE!E24` | Margem de contribuição = `E10 - E14 + E51`. Soma o IRPJ e a CSLL de volta (inconsistência da planilha reproduzida: eles também são subtraídos em `E55`). |
| C-DRE-07 | `DRE!E26`, `E27:E44` | Custos fixos = os 18 itens de `CustoFixo!D9:D26`; total = `CustoFixo!D62`. |
| C-DRE-08 | `DRE!E46` | Resultado operacional = `E24 - E26`. |
| C-DRE-09 | `DRE!E48`, `E49` | Investimentos = `IF(Financ.Parcela > 0, Financ.Parcela, 0)`. |
| C-DRE-10 | `DRE!E51`, `E52`, `E53` | IRPJ e CSLL = 0 em MEI e Simples; Presumido ou Real conforme `Tributos!G11:G12` ou `I11:I12`. `E51 = E52 + E53`. |
| C-DRE-11 | `DRE!E55` | Resultado líquido = `E46 - E48 - E51`. |

## Sazonalidade e projeção de 5 anos

Implementação em `src/engine/sazonalidade.ts` (`calcularSazonalidade`). Abas `Sazonalidade` (ano 1, linhas 9 a 21) e `Sazonalidade2` a `Sazonalidade5` (linhas 9 a 22: a linha 20 extra é o acumulado desde o início, o que desloca lucratividade e rentabilidade para 21 e 22).

| Id | Origem | Regra |
| --- | --- | --- |
| C-SAZ-01 | `Sazonalidade!C10` | Receita do mês = `DRE!E10 x índice x estágio`; estágio `"NA"` zera a receita. |
| C-SAZ-02 | `Sazonalidade2..5!C10`, `C13`, `C24`, `C25` | Na planilha, os anos 2 a 5 não têm linha de estágio: a receita é `DRE!E10 x índice` (sem multiplicar pelo estágio) e o custo fixo é `DRE!E26 x (1 + variação)` sem a condição `"NA"` do ano 1. O índice é fórmula que segue o ano 1 (`Sazonalidade2!C24 = Sazonalidade!C24`); a variação do custo fixo é digitada em cada aba. O domínio guarda os 5 anos e o motor aplica a cada ano o próprio estágio (multiplica a receita e zera receita e custo fixo em `"NA"`), o próprio índice e a própria variação. Motor e planilha só concordam quando o estágio do ano é igual ao do ano 1 e vale 1 (ou `"NA"` não ocorre); o adaptador de testes copia o ano 1 para os anos 2 a 5, e por isso os valores de ouro coincidem. |
| C-SAZ-03 | `Sazonalidade!C11` | Custos variáveis = receita x (`DRE!F14` + diferença dos tributos federais entre o ano do mês e o do primeiro mês, sobre `DRE!E10`; ver C-TRB-14) (0 se `F14` é nulo, pois a receita também é 0). |
| C-SAZ-04 | `Sazonalidade!C12`, `C14` | Margem = receita - custos variáveis; resultado operacional = margem - custos fixos. |
| C-SAZ-05 | `Sazonalidade!C13` | Custos fixos = `DRE!E26 x (1 + variação)`; 0 quando o estágio é `"NA"`. |
| C-SAZ-06 | `Sazonalidade!C15`, nome `Financ`, `Plan1!B3:BI8` | Investimentos do mês = `HLOOKUP(mês, Financ, 6, 0)`, a linha 8 de `Plan1` (parcela total dos financiamentos no mês 1 a 60; anos 2 a 5 usam os meses 13 a 60). |
| C-SAZ-07 | `Sazonalidade!C16`, `C18` | Outros investimentos = 0 (célula vazia). Aporte de capital = 0 no MVP (fomento adiado); o campo existe no resultado. |
| C-SAZ-08 | `Sazonalidade!C17`, `C19`, `Sazonalidade2!C20` | Resultado líquido = operacional - investimentos - outros. Acumulado no ano soma o líquido e o aporte dentro do ano; o acumulado desde o início segue pelos 5 anos. |
| C-SAZ-09 | `Sazonalidade!C20`, `C21`, `Sazonalidade2!C21`, `C22` | Lucratividade = líquido / receita; rentabilidade = líquido / `InvestimentoTotal` (`Indicadores!C11`). Divisor zero vira `null` (o Excel dá `#DIV/0!`). |
| C-SAZ-10 | `Sazonalidade!C9:N9` e as abas 2 a 5 | Datas: o mês 1 é `Capa!I28`; os demais somam dias fixos, não meses de calendário (quirk reproduzido). Ano 1 e ano 3: +31; ano 2 e ano 4: +30 (inclusive o salto do ano anterior); ano 5: 30, 30, 30, 30, 30, 31, 30, 31, 31, 31, 30, 30, digitado célula a célula. O motor soma em UTC para o horário de verão não deslocar o dia. Divergência de robustez: o schema só confere o formato, então uma data impossível (`2025-13-45`, `2025-02-30`) é trocada pelo dia de hoje no fuso local (`dataInicialValida`), em vez de lançar `RangeError`. |
| C-SAZ-11 | `Plan1!B1:BI2` | Acumulado operacional (linha 1) e líquido (linha 2) mês a mês nos 60 meses; o líquido não inclui aporte. |
| C-SAZ-12 | `Sazonalidade!M29` | Necessidade de capital de giro do primeiro ano = `-N19` se o acumulado final do ano 1 é <= 0, senão 0 (a planilha devolve o texto `"0"` no caso positivo; o motor devolve o número 0). |
| C-SAZ-13 | `Sazonalidade!K31` | Lucratividade do ano 1 = soma do líquido / soma da receita; `null` com receita 0. |

## Indicadores

Orquestração em `calcularPlano` (`src/engine/index.ts`): faturamento, pessoal, custos fixos, financiamento, tributos, DRE, investimento (agora com `custosVariaveis` e `custosFixos` do DRE, para o ramo `SALDO_BALANCO`), sazonalidade (usa o `InvestimentoTotal` final) e indicadores. Não há ciclo: o DRE só precisa da depreciação, que independe do capital de giro. Razão com divisor zero vira `null` (o Excel dá `#DIV/0!`); a tela mostra `n/d`.

| ID | Origem | Regra |
| --- | --- | --- |
| C-IND-01 | `Indicadores!C9`, `C10`, `C11` | Investimento = `InvestFixo!D61 + PrazosEstoques!C25`; capital de giro = F40 ou F41 conforme `G40` (`indicadores.capitalGiro`); total = soma (nome `InvestimentoTotal`). |
| C-IND-02 | `Indicadores!C13`, `C14` | Financiamento = `Financiamento!C10` (só o valor a financiar do principal; não é `Financ.total`); capital próprio = total - financiamento. |
| C-IND-03 | `Indicadores!C46`, `C20`, `C21` | Margem de contribuição = `DRE!F24` (margem / receita). Ponto de equilíbrio operacional mensal = `DRE!E26 / margem`; diário = mensal / `DiasUteis` (`C33`). Margem ou receita 0 dá `null`. |
| C-IND-04 | `Indicadores!C24`, `C25` | Equilíbrio financeiro: `(E26 + E48) / margem`, diário idem. |
| C-IND-05 | `Indicadores!C28`, `C29`, `C30` | Equilíbrio econômico: `(E26 + E48 + lucro desejado) / margem`; o lucro desejado (`C28`) vem de `indicadores.lucroDesejado`. |
| C-IND-06 | `Indicadores!F40` | Necessidade de capital de giro pelo ciclo financeiro (ver C-INV-07). |
| C-IND-07 | `Indicadores!F41` | Necessidade de capital de giro pelo saldo do balanço (ver C-INV-08). |
| C-IND-08 | `Indicadores!C41` | Rotação do estoque = `PrazosEstoques!C25 / (DRE!E10 / DiasUteis)`; `null` com receita 0. |
| C-IND-09 | `Indicadores!F47`, `C51` | Lucratividade e rentabilidade médias = `AVERAGE` das 60 células mensais (`Sazonalidade!C20:N20` e `Sazonalidade2..5!C21:N21`; rentabilidade nas linhas 21 e 22). Um mês com `#DIV/0!` contamina o `AVERAGE` do Excel; o motor devolve `null` se algum mês é `null` (por exemplo, estágio `"NA"` no ano 1). |
| C-IND-10 | `Indicadores!C52`, `Plan1!B10` | Rentabilidade de 60 meses = `SUM(Plan1!B2:BI2) / InvestimentoTotal`. Quirk reproduzido: a linha 2 é o resultado líquido ACUMULADO mês a mês, então a soma acumula acumulados (valores como 40 para o Simples) e não é a rentabilidade do período. |
| C-IND-11 | `Indicadores!F51`, `F52` | Prazo de retorno = `HLOOKUP(InvestimentoTotal, Plan1!B1:BI3, 3, 1) + 1` (resultado operacional acumulado, `F51`) e `Plan1!B2:BI3` (líquido acumulado, `F52`), com `"Superior a 60 meses"` acima de 60. A busca aproximada do Excel é binária e supõe linha ordenada; a série acumulada oscila, então o motor reproduz a mesma busca binária. Sem nenhum valor `<= InvestimentoTotal` o Excel dá `#N/A`; o motor devolve 1 mês. |
| C-IND-12 | `Indicadores!C55` | Grau de endividamento = `Financ.total / InvestimentoTotal` (`Financ.total` soma os quatro financiamentos); `null` com investimento 0. |
| C-IND-13 | `Plan1!A15:F15` | Fluxos = `-InvestimentoTotal` e o acumulado no ano (`N19`) dos 5 anos de Sazonalidade. |
| C-IND-14 | `Indicadores!F55`, `F57` | TMA = `indicadores.tma` (padrão 11,35%). VPL = `NPV(F55, Plan1!A15:F15)`: o primeiro fluxo (`A15`) é descontado um período (`vpl`). |
| C-IND-15 | `Indicadores!F56` | TIR = `IRR(Plan1!A15:F15, F55)`: Newton com chute `F55` e bisseção de reserva (`tir`). Sem raiz o Excel dá erro e a célula mostra `"Inferior a zero"`; o motor devolve `null` e a tela escreve o texto. O IRR do Excel itera no máximo cerca de 20 vezes; o motor tenta Newton (até 100 iterações) e depois bisseção, então alguns planos podem mostrar uma taxa onde a planilha mostra "Inferior a zero". |
| C-IND-16 | `Indicadores!J19:M28` | Realização do previsto, com `realizacaoPrevisto` (5%, 50%, 100%, 150%): receita = `E10 x fator`; custo variável = receita x `DRE!F14`; custo fixo = `E26`; custo total = CV + CF + investimentos; resultado = receita - CV - CF - `E48`; lucratividade = resultado / receita; rentabilidade = resultado / `InvestFixo!D61`. Quirk reproduzido: a rentabilidade da primeira coluna é o literal 0 (`J28`). |
| C-IND-17 | `Indicadores!C62:C68` | Acréscimo no preço (`acrescimoPreco`, 10%): receita `E10 x (1 + p)`, custo variável inalterado (`E14`), resultado final = operacional - `E48` - `E51`. |
| C-IND-18 | `Indicadores!F62:F68` | Acréscimo nas vendas (mesmo `C62`): receita `E10 x (1 + p)`, custo variável = nova receita x `DRE!F14`. |
| C-IND-19 | `Indicadores!C71:C77` | Redução no custo da mercadoria (`C71 = C62`): custo variável = `E10 x (F14 - F15) + E15 x (1 - C71)`, com `E15 = CMV + CDS`. |
| C-IND-20 | `Indicadores!F71:F77` | Redução no custo fixo (`F71 = C62`): custo fixo = `E26 x (1 - F71)`. |
| C-IND-21 | `Indicadores!C80:C86` | Política de descontos (`descontoPolitica`, 10%): receita `E10 x (1 - d)`, custos inalterados. |