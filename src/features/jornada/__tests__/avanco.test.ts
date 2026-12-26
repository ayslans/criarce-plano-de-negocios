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
const com = (situacao: Situacao, pareceres: Parecer[] = [], conclusoes = {}) => calcularAvanco({ plano: { situacao, pareceres }, requisitos: nada }, conclusoes)

it.each([
  ["ajustes", com("ajustes", [parecer("ajustes", "2027-01-15")], { 1: "2027-01-06" }), { tipo: "parecer", fase: 2, prazo: "2027-01-15" }],
  ["em preenchimento", com("em-preenchimento"), { tipo: "continuar", fase: 2, prazo: null }],
  ["não iniciado", com("nao-iniciado"), { tipo: "comecar", fase: 2, prazo: null }],
  ["em avaliação", com("em-avaliacao"), { tipo: "criarce", fase: 1, prazo: null }],
  ["aceito, com a 1 e a 3 concluídas", com("aceito", [parecer("aceito")], { 1: "2027-01-06", 3: "2027-01-07" }), { tipo: "criarce", fase: 4, prazo: null }],
])("próximo passo com o plano %s", (_, { proximo }, esperado) => {
  expect(proximo).toEqual(esperado)
})

it("o aceite conclui a fase do documento, com a data do parecer, e as demais vêm do registro", () => {
  const requisitos = { situacao: "aceito" as const, pareceres: [parecer("aceito")] }
  const { fases } = calcularAvanco({ plano: { situacao: "ajustes", pareceres: [parecer("aceito"), parecer("ajustes", "2027-01-15")] }, requisitos }, { 1: "2027-01-06" })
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
