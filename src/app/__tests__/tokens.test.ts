import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

type Tema = Record<string, string>
type Tokens = { semanticos: { claro: Tema; escuro: Tema } }

const raiz = process.cwd()
const tokens: Tokens = JSON.parse(readFileSync(join(raiz, "docs/tokens.json"), "utf8"))
const css = readFileSync(join(raiz, "src/app/globals.css"), "utf8")

const luminancia = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contraste = (hexA: string, hexB: string) => {
  const [maior, menor] = [luminancia(hexA), luminancia(hexB)].sort((a, b) => b - a)
  return (maior + 0.05) / (menor + 0.05)
}

const bloco = (seletor: string) => {
  const inicio = css.indexOf(`${seletor} {`)
  return inicio < 0 ? "" : css.slice(inicio, css.indexOf("}", inicio))
}

const papeis = [
  "fundo", "superficie", "superficie-elevada", "borda", "texto", "texto-suave",
  "acao", "acao-texto", "acao-hover", "foco", "positivo", "negativo", "alerta", "info", "destaque", "verde-texto",
]

describe("tokens CriarCE", () => {
  it("define a cor de ação de cada tema", () => {
    expect(tokens.semanticos.claro.acao).toBe("#1679AC")
    expect(tokens.semanticos.escuro.acao).toBe("#2AAAE2")
  })

  it.each(["claro", "escuro"] as const)("contraste AA no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    expect(contraste(t.texto, t.fundo)).toBeGreaterThanOrEqual(4.5)
    expect(contraste(t["acao-texto"], t.acao)).toBeGreaterThanOrEqual(4.5)
    expect(contraste(t["acao-texto"], t["acao-hover"])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(["claro", "escuro"] as const)("positivo e negativo legíveis sobre fundo e superfície no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    ;["positivo", "negativo"].forEach((papel) =>
      ["fundo", "superficie"].forEach((base) =>
        expect(contraste(t[papel], t[base])).toBeGreaterThanOrEqual(4.5),
      ),
    )
  })

  it.each(["claro", "escuro"] as const)("verde-texto legível (4,5:1) sobre fundo e superfície no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    ;["fundo", "superficie"].forEach((base) =>
      expect(contraste(t["verde-texto"], t[base])).toBeGreaterThanOrEqual(4.5),
    )
  })

  it.each(["claro", "escuro"] as const)("borda tem contraste de componente (3:1) sobre a superfície no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    expect(contraste(t.borda, t.superficie)).toBeGreaterThanOrEqual(3)
  })

  it.each([
    [":root[data-prototipo]", ":root"],
    ["[data-prototipo] .dark", '[data-theme="escuro"]'],
  ])("a paleta do protótipo em %s segue o design system", (seletor, origem) => {
    const ds = readFileSync(join(raiz, "docs/design-system/tokens.css"), "utf8")
    const tema = ds.slice(ds.indexOf(`${origem} {`), ds.indexOf("}", ds.indexOf(`${origem} {`)))
    const corpo = bloco(seletor).toLowerCase()
    const cores = ["fundo", "superficie", "superficie-elevada", "borda", "texto", "texto-suave", "negativo"]
    cores.forEach((papel) => expect(corpo).toContain(`--${papel}: ${tema.match(new RegExp(`--${papel}: (#[0-9a-f]+)`))![1]};`))
  })

  it.each([
    [":root", "claro"],
    [".dark", "escuro"],
  ] as const)("globals.css declara todos os papéis em %s com o valor do tema %s", (seletor, tema) => {
    const corpo = bloco(seletor)
    papeis.forEach((papel) => {
      expect(corpo).toContain(`--${papel}: ${tokens.semanticos[tema][papel]}`)
    })
  })
})

