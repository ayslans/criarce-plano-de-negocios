// Gera src/engine/tabelas/ocupacoes-mei.ts a partir do dump da aba Aliquotas (tabela `EI`, Aliquotas!O80:T559).
// Uso: node scripts/gerar-ocupacoes-mei.mjs
import { readFileSync, writeFileSync } from "node:fs"

const DUMP = "reference/planilha/formulas/Aliquotas.txt"
const SAIDA = "src/engine/tabelas/ocupacoes-mei.ts"
const PRIMEIRA = 80
const ULTIMA = 559

const celulas = new Map(
  readFileSync(DUMP, "utf8")
    .split(/\r?\n/)
    .filter((linha) => /^[A-Z]+\d+\t/.test(linha))
    .map((linha) => {
      const [ref, ...resto] = linha.split("\t")
      return [ref, resto.join("\t")]
    }),
)

const linhas = []
for (let l = PRIMEIRA; l <= ULTIMA; l++) {
  const ocupacao = celulas.get(`O${l}`)
  const classe = celulas.get(`T${l}`)
  if (!ocupacao || !classe) continue
  linhas.push(`  [${JSON.stringify(ocupacao)}, ${JSON.stringify(classe)}],`)
}

const conteudo = `// Arquivo gerado por scripts/gerar-ocupacoes-mei.mjs. Não editar à mão.
import type { ClasseMei } from "./aliquotas"

/** Aliquotas!O80:O559 (ocupação) e T80:T559 (classe), tabela \`EI\` usada por ImpostoDetalhado!C38. */
export const OCUPACOES_MEI: readonly (readonly [string, ClasseMei])[] = [
${linhas.join("\n")}
]
`

writeFileSync(SAIDA, conteudo, "utf8")
console.log(`${linhas.length} ocupações gravadas em ${SAIDA}`)
