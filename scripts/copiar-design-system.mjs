// Copia o design system "Jornada Hard" para docs/design-system, com prévias que abrem direto no navegador.
// Uso: node scripts/copiar-design-system.mjs <pasta project/ baixada do design system>
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

const origem = process.argv[2]
const destino = join(import.meta.dirname, "../docs/design-system")
const ler = (caminho) => readFileSync(join(origem, caminho), "utf8").replaceAll("\r\n", "\n")

// Lê tudo antes de apagar a cópia anterior: uma origem errada interrompe aqui, sem perda.
const { assetGroups } = JSON.parse(ler("design-system.json"))
const tokens = JSON.parse(ler("tokens.json"))
const arquivos = readdirSync(origem, { recursive: true, withFileTypes: true })
  .filter((item) => item.isFile() && /\.(md|html|css|json)$/.test(item.name) && item.name !== "design-system.json")
  .map((item) => join(item.parentPath, item.name).slice(join(origem, "/").length).replaceAll("\\", "/"))

const variaveis = (tema) => tokens.color.tokens
  .map(({ name, value }) => `  --${name}: ${(value[tema] ?? value.claro).replace(/^\{(.+)\}$/, "var(--$1)")};`)
  .join("\n")
const medidas = [tokens.spacing, tokens.radius, tokens.shadow].flatMap((familia) => familia.tokens)
  .map(({ name, value }) => `  --${name}: ${value};`)
  .join("\n")
const folha = `/* Gerado de tokens.json por scripts/copiar-design-system.mjs. */
:root {
${variaveis("claro")}
${medidas}
  --font-sans: ${tokens.type.families.sans};
}
[data-theme="escuro"] {
${variaveis("escuro")}
}
`

// O logo já está em public/. As poses do Ivo entram em assets/Personagem depois de confirmado o direito de uso.
const imagens = Object.values(assetGroups).flatMap(({ name: grupo, files }) => Object.values(files)
  .map(({ name, blob }) => [`/_blob/${blob}`, grupo === "Marca" ? `../../../../public/${name}` : `../../assets/${grupo}/${name}`]))
const comImagens = (html) => imagens.reduce((texto, [de, para]) => texto.replaceAll(de, para), html)
const estilos = '<link rel="stylesheet" href="../../tokens.css"><link rel="stylesheet" href="../bundle.css">'
const converter = (caminho) => caminho.endsWith("preview.html") ? comImagens(ler(caminho)).replace("</head>", () => `${estilos}</head>`) : ler(caminho)

const conteudos = arquivos.filter((caminho) => caminho !== "tokens.css").map((caminho) => [caminho, converter(caminho)])
const pendente = conteudos.find(([, texto]) => texto.includes("/_blob/"))
if (pendente) throw new Error(`Imagem sem registro em design-system.json: ${pendente[0]}`)

rmSync(destino, { recursive: true, force: true })
for (const [caminho, texto] of [...conteudos, ["tokens.css", folha]]) {
  const alvo = join(destino, caminho)
  mkdirSync(dirname(alvo), { recursive: true })
  writeFileSync(alvo, texto)
}
console.log(`${conteudos.length + 1} arquivos em docs/design-system`)
