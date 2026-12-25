import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { atender, enviados, fetchMock, jornada, resposta, servidor } from "@/features/jornada/__tests__/api-falsa"
import { gravarJornada, lerJornada } from "@/features/jornada/cliente-jornada"
import { comToken, responderToken } from "@/lib/__tests__/com-token"

beforeEach(() => {
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  fetchMock.mockReset().mockImplementation(atender)
  Object.assign(servidor, { jornada, nomeSugerido: "Marina Lopes", equipe: null })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it("lê a jornada e o nome sugerido", async () => {
  expect(await lerJornada()).toEqual({ jornada, nomeSugerido: "Marina Lopes", equipe: null })
})

it("trocar a trilha relê a jornada e envia o perfil mais novo", async () => {
  await lerJornada()
  // Outra aba mudou o perfil depois da primeira leitura.
  const perfil = { ...jornada.perfil, cidade: "Crato" }
  servidor.jornada = { perfil, trilha: "ideacao" }
  expect(await gravarJornada({ trilha: "tracao" })).toEqual({ perfil, trilha: "tracao" })
  expect(enviados()).toEqual([{ perfil, trilha: "tracao" }])
})

it("editar o perfil mantém a trilha, e o primeiro perfil sai sem trilha", async () => {
  servidor.jornada = { ...jornada, trilha: "tracao" }
  await gravarJornada({ perfil: jornada.perfil, alterados: {} })
  servidor.jornada = null
  await gravarJornada({ perfil: jornada.perfil, alterados: {} })
  expect(enviados()).toEqual([{ ...jornada, trilha: "tracao" }, jornada])
})

it("na equipe, o primeiro perfil parte da trilha dela", async () => {
  Object.assign(servidor, { jornada: null, equipe: { startup: "Maré Clara", cidade: "Fortaleza", trilha: "tracao" } })
  await gravarJornada({ perfil: jornada.perfil, alterados: jornada.perfil })
  expect(enviados()).toEqual([{ ...jornada, trilha: "tracao" }])
})

it("se a releitura falhar, nada é enviado", async () => {
  fetchMock.mockResolvedValue(resposta(503))
  await expect(gravarJornada({ trilha: "tracao" })).rejects.toThrow("Falha 503 em /api/jornada")
  expect(enviados()).toEqual([])
})

it.each([503, 400])("com a releitura feita e a gravação em %s, a promessa é rejeitada", async (status) => {
  fetchMock.mockImplementation(async (url, init) => (init?.method === "PUT" ? resposta(status) : atender(url, init)))
  await expect(gravarJornada({ trilha: "tracao" })).rejects.toThrow(`Falha ${status} em /api/jornada`)
  expect(enviados()).toHaveLength(1)
})
