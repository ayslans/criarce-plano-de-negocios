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
  "acao", "acao-texto", "acao-hover", "acao-hover-texto", "link", "foco", "positivo", "negativo", "alerta", "info", "destaque", "verde-texto", "serie-receita",
]

describe("tokens CriarCE", () => {
  it("define a cor de ação de cada tema", () => {
    expect(tokens.semanticos.claro.acao).toBe("#161A1E")
    expect(tokens.semanticos.escuro.acao).toBe("#2AAAE2")
  })

  it.each(["claro", "escuro"] as const)("contraste AA no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    expect(contraste(t.texto, t.fundo)).toBeGreaterThanOrEqual(4.5)
    expect(contraste(t["acao-texto"], t.acao)).toBeGreaterThanOrEqual(4.5)
    expect(contraste(t["acao-hover-texto"], t["acao-hover"])).toBeGreaterThanOrEqual(4.5)
    expect(contraste(t.link, t.fundo)).toBeGreaterThanOrEqual(4.5)
    expect(contraste(t.link, t.superficie)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(["claro", "escuro"] as const)("positivo e negativo legíveis sobre fundo e superfície no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    ;["positivo", "negativo"].forEach((papel) =>
      ["fundo", "superficie"].forEach((base) =>
        expect(contraste(t[papel], t[base])).toBeGreaterThanOrEqual(4.5),
      ),
    )
  })

  it.each(["claro", "escuro"] as const)("receita difere do lucro e tem 3:1 sobre o fundo no tema %s", (tema) => {
    const t = tokens.semanticos[tema]
    expect(t["serie-receita"]).not.toBe(t.positivo)
    expect(contraste(t["serie-receita"], t.fundo)).toBeGreaterThanOrEqual(3)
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
    [":root", "claro"],
    ['[data-theme="escuro"]', "escuro"],
  ] as const)("os tokens seguem o design system em %s", (seletor, tema) => {
    const ds = readFileSync(join(raiz, "docs/design-system/tokens.css"), "utf8")
    const inicio = ds.indexOf(`${seletor} {`)
    const corpo = ds.slice(inicio, ds.indexOf("}", inicio))
    const resolver = (papel: string): string => {
      const valor = corpo.match(new RegExp(`--${papel}: ([^;]+);`))?.[1] ?? ""
      const alvo = valor.match(/^var\(--(.+)\)$/)?.[1]
      return alvo ? resolver(alvo) : valor.toUpperCase()
    }
    // Papéis que só o app tem: o tokens.css do design system não os declara.
    const soDoApp = ["info", "destaque", "verde-texto"]
    Object.entries(tokens.semanticos[tema])
      .filter(([papel]) => !soDoApp.includes(papel))
      .forEach(([papel, valor]) => expect([papel, resolver(papel)]).toEqual([papel, valor]))
  })

  it.each([
    [":root", "claro"],
    [".dark", "escuro"],
  ] as const)("globals.css declara todos os papéis em %s com o valor do tema %s", (seletor, tema) => {
    const corpo = bloco(seletor)
    papeis.forEach((papel) => {
      expect(corpo).toContain(`--${papel}: ${tokens.semanticos[tema][papel]};`)
    })
  })

  it("a impressão mantém as cores", () => {
    const impressao = css.slice(css.indexOf("@media print"))
    const cores = { acao: "#1679AC", link: "#1679AC", positivo: "#0B7A3F", negativo: "#C9272D", "acao-hover-texto": "#FFFFFF", "serie-receita": "#1679AC" }
    Object.entries(cores).forEach(([papel, valor]) => expect(impressao).toContain(`--${papel}: ${valor};`))
  })

  it("a impressão define todos os papéis que o tema escuro redefine", () => {
    const impressao = css.slice(css.indexOf("@media print"))
    const claro = impressao.slice(0, impressao.indexOf("}", impressao.indexOf(":root, .dark")))
    const redefinidos = [...bloco(".dark").matchAll(/(--[\w-]+):/g)].map((m) => m[1])
    expect(redefinidos.length).toBeGreaterThan(0)
    expect(redefinidos.filter((papel) => !claro.includes(`${papel}:`))).toEqual([])
  })

  it("a impressão pede o esquema claro ao navegador", () => {
    const impressao = css.slice(css.indexOf("@media print"))
    expect(impressao.slice(0, impressao.indexOf("}"))).toContain("color-scheme: light !important;")
  })

  it("não resta data-prototipo em globals.css", () => {
    expect(css).not.toContain("data-prototipo")
  })
})
