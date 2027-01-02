import { describe, expect, it } from "vitest"
import { formatarData, formatarDataExtenso, formatarMoeda, formatarPercentual, parseNumeroBR } from "../formatters"

const normalizar = (s: string) => s.replace(/[\u00a0\u202f]/g, " ")

describe("formatarMoeda", () => {
  it("formata em reais", () => expect(normalizar(formatarMoeda(1234.56))).toBe("R$ 1.234,56"))
  it("formata negativo com sinal na frente", () => expect(normalizar(formatarMoeda(-300))).toBe("-R$ 300,00"))
  it.each([0, -0, -0.001])("%d vira zero, sem sinal", (v) => expect(normalizar(formatarMoeda(v))).toBe("R$ 0,00"))
  it("null vira n/d", () => expect(formatarMoeda(null)).toBe("n/d"))
})

describe("formatarPercentual", () => {
  it("recebe fração", () => expect(normalizar(formatarPercentual(0.125))).toBe("12,50%"))
  it("respeita casas", () => expect(normalizar(formatarPercentual(0.125, 0))).toBe("13%"))
  it("formata negativo com sinal na frente", () => expect(formatarPercentual(-0.1287)).toBe("-12,87%"))
  it.each([0, -0, -0.00001])("%d vira zero, sem sinal", (v) => expect(formatarPercentual(v)).toBe("0,00%"))
  it("null vira n/d", () => expect(formatarPercentual(null)).toBe("n/d"))
})

describe("formatarData", () => {
  it("formata Date", () => expect(formatarData(new Date(2026, 11, 17))).toBe("17/12/2026"))
  it("um instante com horário vira o dia de quem lê, como na data por extenso", () =>
    expect(formatarData(new Date(2026, 11, 25, 22, 30).toISOString())).toBe("25/12/2026"))
  it("formata ISO sem deslocar fuso", () => expect(formatarData("2026-12-17")).toBe("17/12/2026"))
})

describe("formatarDataExtenso", () => {
  it("formata ISO sem deslocar fuso", () => expect(formatarDataExtenso("2027-01-15")).toBe("15 de janeiro de 2027"))
  it("um instante vira o dia de quem lê", () => expect(formatarDataExtenso(new Date(2026, 11, 31, 23, 59))).toBe("31 de dezembro de 2026"))
})

describe("parseNumeroBR", () => {
  it.each([
    ["1.234,56", 1234.56],
    ["R$ 10,5", 10.5],
    ["-300", -300],
    ["12,5%", 12.5],
    ["1.234", 1234],
    ["-R$ 1.000,00", -1000],
  ])("converte %s", (texto, esperado) => expect(parseNumeroBR(texto)).toBe(esperado))

  it.each(["abc", "", "  ", "1,2,3", "12abc", "1234.56", "12.5", "1..2", "1R$2", "1.2.3"])("rejeita %j", (texto) => expect(parseNumeroBR(texto)).toBeNull())
})
