import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClientePlanos } from "@/features/plano/cliente-planos"
import { comToken, responderToken } from "@/lib/__tests__/com-token"

const fetchMock = vi.fn()
let cliente: ClientePlanos

const resposta = (status: number, cabecalhos: Record<string, string> = {}) => ({
  ok: status < 400,
  status,
  headers: new Headers(cabecalhos),
  json: async () => (status === 202 ? { erro: "Esta gravação aguarda aprovação." } : {}),
})

beforeEach(async () => {
  // O mapa de chaves vive no módulo: cada teste começa com um mapa vazio.
  vi.resetModules()
  cliente = (await import("@/features/plano/cliente-planos")).clienteHttp
  fetchMock.mockReset()
  fetchMock.mockImplementation(async () => resposta(200))
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  await (await import("@/lib/api")).renovarToken()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const chaves = (): string[] => fetchMock.mock.calls.map(([, init]) => init?.headers["idempotency-key"])
const salvar = (empresa = "A", id = "p1", secao: "capa" | "fofa" = "capa") => cliente.salvarSecao(id, secao, { empresa })
const falhar = async (envio: () => Promise<unknown>) => expect(envio()).rejects.toThrow()

describe("chave de idempotência", () => {
  it("criar e salvarSecao enviam Idempotency-Key no formato aceito", async () => {
    await cliente.criar("Plano")
    await salvar()
    expect(chaves()).toHaveLength(2)
    for (const chave of chaves()) expect(chave).toMatch(/^[A-Za-z0-9:_-]{16,128}$/)
    expect(chaves()[0]).not.toBe(chaves()[1])
    expect(fetchMock.mock.calls[0][1].headers["content-type"]).toBe("application/json")
  })

  it("falha de rede e reenvio do mesmo conteúdo repetem a chave", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await falhar(() => cliente.criar("Plano"))
    await falhar(() => cliente.criar("Plano"))
    await cliente.criar("Plano")
    expect(new Set(chaves()).size).toBe(1)
  })

  it("resposta de sucesso ilegível mantém a chave", async () => {
    fetchMock.mockResolvedValueOnce({ ...resposta(201), json: () => Promise.reject(new SyntaxError("corpo cortado")) })
    await falhar(() => cliente.criar("Plano"))
    await cliente.criar("Plano")
    expect(chaves()[1]).toBe(chaves()[0])
  })

  it("depois do sucesso, o mesmo conteúdo leva chave nova", async () => {
    await salvar()
    await salvar()
    expect(chaves()[1]).not.toBe(chaves()[0])
  })

  it("A falha, B é salvo, A é reenviado: A leva chave diferente da primeira", async () => {
    fetchMock.mockResolvedValueOnce(resposta(500))
    await falhar(() => salvar("A"))
    await salvar("B")
    await salvar("A")
    expect(new Set(chaves()).size).toBe(3)
  })

  it("o sucesso de um envio antigo não apaga a chave do conteúdo mais novo", async () => {
    let concluirA: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (concluirA = r))).mockResolvedValueOnce(resposta(500))
    const envioA = salvar("A")
    await falhar(() => salvar("B"))
    concluirA(resposta(200))
    await envioA
    await salvar("B")
    expect(chaves()[2]).toBe(chaves()[1])
  })

  it("dois envios simultâneos iguais levam a mesma chave", async () => {
    await Promise.all([salvar(), salvar()])
    expect(chaves()[1]).toBe(chaves()[0])
  })

  it("dois envios iguais com 401 são ambos repetidos com a mesma chave", async () => {
    fetchMock.mockResolvedValueOnce(resposta(401)).mockResolvedValueOnce(resposta(401))
    await Promise.all([salvar(), salvar()])
    expect(chaves()).toHaveLength(4)
    expect(new Set(chaves()).size).toBe(1)
  })

  it("criações com nomes diferentes são independentes: a segunda não cancela a repetição da primeira", async () => {
    fetchMock.mockResolvedValueOnce(resposta(401)).mockResolvedValueOnce(resposta(401))
    await Promise.all([cliente.criar("Um"), cliente.criar("Dois")])
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).nome).sort()).toEqual(["Dois", "Dois", "Um", "Um"])
  })

  it("seções e planos diferentes não compartilham chave", async () => {
    fetchMock.mockImplementation(async () => resposta(500))
    await falhar(() => salvar("A", "p1", "capa"))
    await falhar(() => salvar("A", "p1", "fofa"))
    await falhar(() => salvar("A", "p2", "capa"))
    expect(new Set(chaves()).size).toBe(3)
    // Nenhuma entrada foi substituída pela outra.
    await falhar(() => salvar("A", "p1", "capa"))
    expect(chaves()[3]).toBe(chaves()[0])
  })

  it("resposta 400 ou 409 descarta a chave; 401, 500 e 503 mantêm", async () => {
    const repetiu = async (status: number) => {
      fetchMock.mockClear()
      fetchMock.mockImplementation(async () => resposta(status))
      await falhar(() => salvar(`status ${status}`))
      await falhar(() => salvar(`status ${status}`))
      return new Set(chaves()).size === 1
    }
    for (const status of [400, 409]) expect(await repetiu(status), `${status}`).toBe(false)
    for (const status of [401, 500, 503]) expect(await repetiu(status), `${status}`).toBe(true)
  })

  it("404 é recusa final gravada no servidor: descarta a chave", async () => {
    fetchMock.mockResolvedValueOnce(resposta(404))
    await falhar(() => salvar())
    await salvar()
    expect(chaves()[1]).not.toBe(chaves()[0])
  })

  it("409 com Retry-After mantém a chave", async () => {
    fetchMock.mockResolvedValueOnce(resposta(409, { "Retry-After": "30" }))
    await falhar(() => cliente.criar("Plano"))
    await cliente.criar("Plano")
    expect(chaves()[1]).toBe(chaves()[0])
  })

  describe("recarregar a lista depois de criar sem resposta", () => {
    const semRede = () => Promise.reject(new TypeError("Failed to fetch"))
    const adiar = () => {
      let concluir: (r: unknown) => void = () => {}
      fetchMock.mockImplementationOnce(() => new Promise((r) => (concluir = r)))
      return () => concluir(resposta(200))
    }
    const chavesDeCriacao = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST").map(([, init]) => init.headers["idempotency-key"])
    const criarSemRede = () => {
      fetchMock.mockImplementationOnce(semRede)
      return falhar(() => cliente.criar("Plano"))
    }

    it("a próxima criação leva chave nova", async () => {
      await criarSemRede()
      await cliente.listar()
      await cliente.criar("Plano")
      expect(new Set(chavesDeCriacao()).size).toBe(2)
    })

    it("lista que falha mantém a chave", async () => {
      await criarSemRede()
      fetchMock.mockResolvedValueOnce(resposta(503))
      await falhar(() => cliente.listar())
      await cliente.criar("Plano")
      expect(new Set(chavesDeCriacao()).size).toBe(1)
    })

    it("lista pedida antes da falha mantém a chave: ela pode não trazer o plano", async () => {
      const concluirLista = adiar()
      const lista = cliente.listar()
      await criarSemRede()
      concluirLista()
      await lista
      await cliente.criar("Plano")
      expect(new Set(chavesDeCriacao()).size).toBe(1)
    })

    it("lista recarregada durante um reenvio não tira a chave dele", async () => {
      await criarSemRede()
      const concluirLista = adiar()
      const lista = cliente.listar()
      await criarSemRede()
      concluirLista()
      await lista
      await criarSemRede()
      expect(new Set(chavesDeCriacao()).size).toBe(1)
    })

    it("com dois envios simultâneos, a falha de um não solta a chave do outro", async () => {
      let derrubar: (e: Error) => void = () => {}
      fetchMock.mockImplementationOnce(() => new Promise((_, r) => (derrubar = r)))
      const primeiro = falhar(() => cliente.criar("Plano"))
      await criarSemRede()
      await cliente.listar()
      derrubar(new TypeError("Failed to fetch"))
      await primeiro
      await cliente.criar("Plano")
      expect(new Set(chavesDeCriacao()).size).toBe(1)
    })
  })

  it("202 não é tratado como plano salvo e mantém a chave", async () => {
    fetchMock.mockResolvedValueOnce(resposta(202))
    await expect(salvar()).rejects.toThrow("Falha 202")
    await salvar()
    expect(chaves()[1]).toBe(chaves()[0])
  })
})

describe("edição simultânea", () => {
  const BASE = "00000000-0000-4000-8000-000000000001.3"
  const enviado = (n: number): Record<string, string> => fetchMock.mock.calls[n][1].headers
  const pendentes = (n: number) => enviado(n)["plano-pendentes"]?.split(",") ?? []
  const semRede = () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))
  const adiar = () => {
    let concluir: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (concluir = r)))
    return (r: unknown) => concluir(r)
  }
  const perder = async (empresa: string, id?: string, secao?: "capa" | "fofa") => {
    semRede()
    await falhar(() => salvar(empresa, id, secao))
  }

  it("abrir e gravar devolvem a versão do cabeçalho; sem ele, nenhuma", async () => {
    fetchMock.mockImplementation(async () => resposta(200, { "Plano-Versao": BASE }))
    expect(await cliente.obter("p1")).toEqual({ versao: BASE })
    expect(await salvar()).toEqual({ versao: BASE })
    fetchMock.mockImplementation(async () => resposta(200))
    expect(await cliente.obter("p1")).toEqual({})
  })

  it("a gravação leva a base recebida, também com keepalive; sem base nem pendentes, os cabeçalhos são omitidos", async () => {
    await cliente.salvarSecao("p1", "capa", { empresa: "A" }, { base: BASE, keepalive: true })
    await salvar("B")
    expect(enviado(0)["plano-base"]).toBe(BASE)
    expect(fetchMock.mock.calls[0][1].keepalive).toBe(true)
    expect(enviado(0)).not.toHaveProperty("plano-pendentes")
    expect(enviado(1)).not.toHaveProperty("plano-base")
  })

  it.each(["secao_alterada", "fora_da_equipe"])("409 com o motivo %s vira ConflitoError e libera a chave", async (motivo) => {
    const { ConflitoError } = await import("@/features/plano/cliente-planos")
    fetchMock.mockResolvedValueOnce({ ...resposta(409), json: async () => ({ erro: "Recusado.", motivo }) })
    const erro = await salvar("A").catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ConflitoError)
    expect(erro).toMatchObject({ motivo })
    await salvar("A")
    expect(chaves()[1]).not.toBe(chaves()[0])
    expect(pendentes(1)).toEqual([])
  })

  it("resposta_perdida_e_nova_edicao_enviam_a_chave_pendente", async () => {
    await perder("A")
    await perder("AB")
    await salvar("ABC")
    expect(pendentes(1)).toEqual([chaves()[0]])
    expect(pendentes(2)).toEqual(chaves().slice(0, 2))
    // Confirmada, a gravação esvazia a lista.
    await salvar("ABCD")
    expect(pendentes(3)).toEqual([])
  })

  it("o reenvio do mesmo texto não cita a própria chave", async () => {
    await perder("A")
    await salvar("A")
    expect(chaves()[1]).toBe(chaves()[0])
    expect(pendentes(1)).toEqual([])
  })

  it("a confirmação de um envio não solta a chave de outro posterior sem resposta", async () => {
    const concluir = adiar()
    const primeiro = salvar("A")
    await perder("AB")
    concluir(resposta(200))
    await primeiro
    await salvar("ABC")
    expect(pendentes(2)).toEqual([chaves()[1]])
  })

  it("a confirmação de um envio não solta a chave de outro anterior ainda em voo", async () => {
    const concluir = adiar()
    const primeiro = salvar("A")
    await salvar("AB")
    await salvar("ABC")
    expect(pendentes(2)).toEqual([chaves()[0]])
    concluir(resposta(200))
    await primeiro
  })

  it("pendentes são de uma seção de um plano", async () => {
    await perder("A", "p1", "capa")
    await salvar("B", "p2", "capa")
    await salvar("B", "p1", "fofa")
    expect(pendentes(1)).toEqual([])
    expect(pendentes(2)).toEqual([])
  })

  it("com mais de 20 pendentes, seguem as 20 mais recentes", async () => {
    for (let n = 0; n < 23; n++) await perder(`texto ${n}`)
    await salvar("final")
    expect(pendentes(23)).toEqual(chaves().slice(3, 23))
  })

  describe("releitura do plano", () => {
    it("esvazia as chaves sem pedido em voo, e o mesmo texto leva chave nova", async () => {
      await perder("A")
      await cliente.obter("p1")
      await salvar("A")
      const [primeira, segunda] = chaves().filter(Boolean)
      expect(segunda).not.toBe(primeira)
      expect(pendentes(2)).toEqual([])
    })

    it("não solta a chave em voo quando ela começou, nem a reenviada durante ela", async () => {
      const cair = adiar()
      const emVoo = falhar(() => salvar("A"))
      await cliente.obter("p1")
      cair(resposta(500))
      await emVoo
      const concluirLeitura = adiar()
      const leitura = cliente.obter("p1")
      await perder("A")
      concluirLeitura(resposta(200))
      await leitura
      await salvar("AB")
      const envios = fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH").map(([, init]) => init.headers)
      expect(envios[1]["idempotency-key"]).toBe(envios[0]["idempotency-key"])
      expect(envios[2]["plano-pendentes"]).toBe(envios[0]["idempotency-key"])
    })

    it("que falha, ou que é de outro plano, mantém as chaves", async () => {
      await perder("A")
      fetchMock.mockResolvedValueOnce(resposta(503))
      await falhar(() => cliente.obter("p1"))
      await cliente.obter("p10")
      await salvar("AB")
      expect(pendentes(3)).toEqual([chaves()[0]])
    })

    it("mantém as chaves das seções por salvar, que ela não refaz", async () => {
      await perder("A", "p1", "capa")
      await perder("A", "p1", "fofa")
      await cliente.obter("p1", ["capa"])
      await salvar("AB", "p1", "capa")
      await salvar("AB", "p1", "fofa")
      expect(pendentes(3)).toEqual([chaves()[0]])
      expect(pendentes(4)).toEqual([])
    })
  })
})
