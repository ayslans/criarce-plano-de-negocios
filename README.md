# CriarCE: Plano de Negócios

Aplicativo web para elaborar planos de negócios em seis etapas (identificação, mercado, marketing, operacional, financeiro e parecer). O motor de cálculo reproduz a planilha de referência do CriarCE e o relatório final pode ser impresso ou salvo em PDF.

## Requisitos

- Node 26
- npm 12

## Como rodar

```
npm install
npm run dev
```

O aplicativo abre em http://localhost:3000 e leva à lista de planos.

Os planos ficam em arquivos JSON na pasta `data/plans`. Para usar outra pasta, defina a variável de ambiente `PLANS_DIR` antes de iniciar.

## Comandos

| Comando | Função |
| --- | --- |
| `npm run test` | Executa os testes (Vitest) |
| `npm run lint` | Executa o ESLint |
| `npm run typecheck` | Verifica os tipos (TypeScript) |
| `npm run build` | Gera a versão de produção |

## Fixtures de referência (golden)

Os testes do motor comparam os resultados com valores extraídos da planilha original.

- Para regenerar as fixtures, execute `scripts/gerar-golden.ps1`. É necessário ter o Excel instalado e o PowerShell 7.5 ou superior.
- Para extrair as fórmulas da planilha, execute `scripts/dump-formulas.py`. É necessário ter o pacote `openpyxl` do Python.

## Documentação

- `docs/calculos.md`: regras de cálculo do motor, com a célula de origem de cada uma.
- `docs/guia-desenvolvimento.md`: convenções e orientações para desenvolver no projeto.
- `docs/superpowers/specs/2026-12-14-criarce-plano-de-negocios-design.md`: documento de design.
- `docs/superpowers/plans/2026-12-17-criarce-app-mvp.md`: plano de implementação do MVP.
