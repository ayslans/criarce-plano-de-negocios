import { expect, it } from "vitest"
import { calcularAvanco } from "@/features/jornada/avanco"
import type { Parecer, Situacao } from "@/features/documentos/tipos"

const parecer = (resultado: Parecer["resultado"], prazo: string | null = null): Parecer => ({
  id: resultado,
  resultado,
  orientacao: "Texto",
  prazo,
  autoria: "Helena Prado",
  data: "2027-01-08",
})
const nada = { situacao: "nao-iniciado" as const, pareceres: [] }
const avaliado = { situacao: "em-avaliacao" as const, pareceres: [] }
const ajustes = (prazo: string) => ({ situacao: "ajustes" as const, pareceres: [parecer("ajustes", prazo)] })
/** Os outros dois documentos não dependem da startup. */
const com = (situacao: Situacao, pareceres: Parecer[] = [], conclusoes = {}) =>
  calcularAvanco({ plano: { situacao, pareceres }, requisitos: avaliado, levantamento: avaliado }, conclusoes)

it.each([
  ["ajustes", com("ajustes", [parecer("ajustes", "2027-01-15")], { 1: "2027-01-06" }), { tipo: "parecer", fase: 2, documento: "plano", prazo: "2027-01-15" }],
  ["em preenchimento", com("em-preenchimento"), { tipo: "continuar", fase: 2, documento: "plano", prazo: null }],
  ["não iniciado", com("nao-iniciado"), { tipo: "comecar", fase: 2, documento: "plano", prazo: null }],
  ["em avaliação", com("em-avaliacao"), { tipo: "criarce", fase: 1, documento: null, prazo: null }],
  ["aceito, com a 1 e a 3 concluídas", com("aceito", [parecer("aceito")], { 1: "2027-01-06", 3: "2027-01-07" }), { tipo: "criarce", fase: 4, documento: null, prazo: null }],
])("próximo passo com o plano %s", (_, { proximo }, esperado) => {
  expect(proximo).toEqual(esperado)
})

it.each([
  ["o prazo mais próximo entre dois ajustes", { plano: ajustes("2027-02-01"), requisitos: nada, levantamento: ajustes("2027-01-15") }, { tipo: "parecer", fase: null, documento: "levantamento", prazo: "2027-01-15" }],
  ["no mesmo prazo, a ordem dos documentos", { plano: avaliado, requisitos: ajustes("2027-01-15"), levantamento: ajustes("2027-01-15") }, { tipo: "parecer", fase: 5, documento: "requisitos", prazo: "2027-01-15" }],
  ["em preenchimento antes de não iniciado", { plano: nada, requisitos: nada, levantamento: { situacao: "em-preenchimento" as const, pareceres: [] } }, { tipo: "continuar", fase: null, documento: "levantamento", prazo: null }],
  ["o próximo não iniciado, com o plano enviado", { plano: avaliado, requisitos: nada, levantamento: nada }, { tipo: "comecar", fase: 5, documento: "requisitos", prazo: null }],
])("entre os três documentos, vale %s", (_, documentos, esperado) => {
  expect(calcularAvanco(documentos, {}).proximo).toEqual(esperado)
})

it("o aceite conclui a fase do documento, com a data do parecer, e as demais vêm do registro", () => {
  const requisitos = { situacao: "aceito" as const, pareceres: [parecer("aceito")] }
  const { fases } = calcularAvanco({ plano: { situacao: "ajustes", pareceres: [parecer("aceito"), parecer("ajustes", "2027-01-15")] }, requisitos, levantamento: requisitos }, { 1: "2027-01-06" })
  expect(fases).toHaveLength(11)
  expect(fases.filter((f) => f.concluidaEm)).toEqual([
    { numero: 1, concluidaEm: "2027-01-06", selo: { nome: "Fundamentos de Hardware", texto: "Conheceu o caminho da concepção à fabricação." } },
    { numero: 5, concluidaEm: "2027-01-08", selo: { nome: "Requisitos", texto: "Registrou o que o produto precisa fazer." } },
  ])
  expect(fases.every((f) => Boolean(f.selo) === Boolean(f.concluidaEm))).toBe(true)
})

it("com tudo que depende da startup e do CriarCE concluído, não há próximo passo", () => {
  const registradas = Object.fromEntries([1, 3, 4, 6, 7, 8, 9, 10, 11].map((n) => [n, "2027-01-06"]))
  expect(com("aceito", [parecer("aceito")], registradas).proximo).toBeNull()
})
