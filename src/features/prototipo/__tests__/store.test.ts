import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { verificarCompletude } from "@/features/plano/completude"
import { businessPlanSchema } from "@/features/plano/schema"
import { hojeMais, listasIniciais } from "@/features/prototipo/dados-iniciais"
import { editavel, planoDaStartup, type Jornada } from "@/features/prototipo/tipos"
import publicado from "./registro-publicado.json"

const CHAVE = "criarce:prototipo"

const carregar = async () => {
  vi.resetModules()
  return import("@/features/prototipo/store")
}

const plano = (id: "marina" | "caio") => businessPlanSchema.parse(JSON.parse(localStorage.getItem(`criarce:plano:${planoDaStartup[id]}`) ?? "null"))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.restoreAllMocks())

describe("dados iniciais", () => {
  it("Marina chega sem perfil e Caio com a jornada em andamento", async () => {
    const { usePrototipo } = await carregar()
    const { sessao, startups } = usePrototipo.getState()
    expect(sessao).toBeNull()
    expect(startups.marina.perfil).toBeNull()
    expect(startups.marina.trilha).toBeNull()
    expect(Object.values(startups.marina.documentos).map((d) => d.situacao)).toEqual(["nao-iniciado", "nao-iniciado", "nao-iniciado"])

    const { perfil, trilha, documentos } = startups.caio
    expect(perfil).toMatchObject({ nome: "Caio Torres", startup: "Maré Clara", cidade: "Fortaleza" })
    expect(trilha).toBe("ideacao")
    expect(documentos.plano.situacao).toBe("ajustes")
    expect(documentos.plano.pareceres).toEqual([expect.objectContaining({ resultado: "ajustes", prazo: hojeMais(10), data: hojeMais(-2), autoria: "Helena Prado" })])
    expect(documentos.requisitos).toMatchObject({ situacao: "em-avaliacao", enviadoEm: hojeMais(-1) })
    expect(Object.keys(documentos.requisitos.respostas)).toEqual(["objetivos", "requisitos", "entregas", "escopoNegativo", "tarefas", "aprovacao"])
    expect(documentos.levantamento.situacao).toBe("em-preenchimento")
    expect(Object.keys(documentos.levantamento.respostas)).toEqual(["contexto", "abordagens", "dados", "sugestoes", "pontosDeAtencao"])
  })

  it("datas usam o dia local no formato AAAA-MM-DD", () => {
    expect(hojeMais(1, new Date(2026, 11, 31, 23, 30))).toBe("2027-01-01")
  })

  it("só avaliação e aceite travam a edição", () => {
    expect((["nao-iniciado", "em-preenchimento", "ajustes"] as const).every(editavel)).toBe(true)
    expect(editavel("em-avaliacao") || editavel("aceito")).toBe(false)
  })

  it("entrar cria os planos: o de Caio está completo e o de Marina é o padrão", async () => {
    const { entrarComo, usePrototipo } = await carregar()
    entrarComo("caio")
    expect(usePrototipo.getState().sessao).toBe("caio")
    expect(verificarCompletude(plano("caio"))).toEqual([])
    expect(plano("caio")).toMatchObject({ id: "prototipo-caio", nome: "Maré Clara" })
    expect(plano("marina")).toMatchObject({ id: "prototipo-marina", nome: "Horta Viva" })
  })
})

describe("ações", () => {
  it("sair encerra a sessão e o registro sobrevive à recarga", async () => {
    const primeira = await carregar()
    primeira.entrarComo("marina")
    primeira.salvarPerfil("marina", { nome: "Marina", startup: "Horta", papel: "Sócia", cidade: "Sobral", telefone: "(88) 90000-0000", maiorDeIdade: true })
    primeira.escolherTrilha("marina", "tracao")
    primeira.sair()

    const { usePrototipo } = await carregar()
    expect(usePrototipo.getState().sessao).toBeNull()
    expect(usePrototipo.getState().startups.marina).toMatchObject({ trilha: "tracao", perfil: { startup: "Horta" } })
  })

  it("trocar de usuário esvazia o plano aberto", async () => {
    const { entrarComo } = await carregar()
    const { usePlanStore } = await import("@/stores/usePlanStore")
    entrarComo("caio")
    usePlanStore.getState().hidratar(plano("caio"))
    entrarComo("marina")
    expect(usePlanStore.getState().plano).toBeNull()
  })

  it("responder passa a em preenchimento e não altera documento travado", async () => {
    const { responder, usePrototipo } = await carregar()
    responder("marina", "requisitos", "objetivos", "Medir a umidade")
    expect(usePrototipo.getState().startups.marina.documentos.requisitos).toMatchObject({ situacao: "em-preenchimento", respostas: { objetivos: "Medir a umidade" } })

    const antes = usePrototipo.getState().startups.caio.documentos.requisitos
    responder("caio", "requisitos", "objetivos", "outro")
    expect(usePrototipo.getState().startups.caio.documentos.requisitos).toEqual(antes)
  })

  it("iniciarPlano só muda o que não foi iniciado", async () => {
    const { iniciarPlano, usePrototipo } = await carregar()
    iniciarPlano("marina")
    iniciarPlano("caio")
    expect(usePrototipo.getState().startups.marina.documentos.plano.situacao).toBe("em-preenchimento")
    expect(usePrototipo.getState().startups.caio.documentos.plano.situacao).toBe("ajustes")
  })

  it("enviar só parte de estado editável", async () => {
    const { enviar, usePrototipo } = await carregar()
    enviar("caio", "levantamento")
    expect(usePrototipo.getState().startups.caio.documentos.levantamento).toMatchObject({ situacao: "em-avaliacao", enviadoEm: hojeMais(0) })

    const antes = usePrototipo.getState().startups.caio.documentos.requisitos
    enviar("caio", "requisitos")
    expect(usePrototipo.getState().startups.caio.documentos.requisitos).toEqual(antes)
  })

  it("registrarParecer exige orientação, prazo nos ajustes e, antes do novo envio, não aceita", async () => {
    const { registrarParecer, usePrototipo } = await carregar()
    const requisitos = () => usePrototipo.getState().startups.caio.documentos.requisitos

    expect(() => registrarParecer("caio", "requisitos", { resultado: "aceito", orientacao: "  ", prazo: null })).toThrow(/orientação/i)
    expect(() => registrarParecer("caio", "requisitos", { resultado: "ajustes", orientacao: "Rever", prazo: null })).toThrow(/prazo/i)
    expect(requisitos().situacao).toBe("em-avaliacao")

    registrarParecer("caio", "requisitos", { resultado: "ajustes", orientacao: " Rever ", prazo: "2030-01-15" })
    expect(requisitos()).toMatchObject({ situacao: "ajustes", pareceres: [{ resultado: "ajustes", orientacao: "Rever", prazo: "2030-01-15", autoria: "Helena Prado", data: hojeMais(0) }] })

    registrarParecer("caio", "requisitos", { resultado: "aceito", orientacao: "Ignorado", prazo: null })
    registrarParecer("caio", "levantamento", { resultado: "aceito", orientacao: "Nunca enviado", prazo: null })
    expect(requisitos().pareceres).toHaveLength(1)
    expect(usePrototipo.getState().startups.caio.documentos.levantamento.pareceres).toEqual([])
  })

  it("aceite guarda o parecer mais novo no fim, sem prazo", async () => {
    const { enviar, registrarParecer, usePrototipo } = await carregar()
    enviar("caio", "plano")
    registrarParecer("caio", "plano", { resultado: "aceito", orientacao: "Muito bom", prazo: "2030-01-15" })
    const { situacao, pareceres } = usePrototipo.getState().startups.caio.documentos.plano
    expect(situacao).toBe("aceito")
    expect(pareceres).toHaveLength(2)
    expect(pareceres.at(-1)).toMatchObject({ resultado: "aceito", prazo: null })
  })
})

const CONCLUSOES = { marina: {}, caio: { 1: hojeMais(-5) } }

describe("equipe e administração", () => {
  it("Caio começa em equipe com Bruna e com Helena, e Marina, sem equipe", async () => {
    const { usePrototipo } = await carregar()
    expect(usePrototipo.getState()).toMatchObject({ equipes: { marina: null, caio: { colega: "integrante", mentoria: true } }, mentoraAtiva: true })
  })

  it("criar, sair e desfazer mudam as pessoas e o vínculo", async () => {
    const { criarEquipe, deixarEquipe, usePrototipo } = await carregar()
    deixarEquipe("caio")
    expect(usePrototipo.getState().equipes.caio).toBeNull()
    criarEquipe("caio")
    expect(usePrototipo.getState().equipes.caio).toEqual({ colega: null, mentoria: false })
  })

  it("quem já saiu da equipe não volta por uma ação pedida antes", async () => {
    const { mudarColega, usePrototipo } = await carregar()
    mudarColega("caio", null)
    expect(() => mudarColega("caio", "representante")).toThrow("Esta pessoa não participa mais da equipe.")
    expect(usePrototipo.getState().equipes.caio).toEqual({ colega: null, mentoria: true })
  })

  it("com o acesso encerrado, nenhum vínculo é criado", async () => {
    const { criarEquipe, definirMentoria, encerrarAcesso, usePrototipo } = await carregar()
    criarEquipe("marina")
    encerrarAcesso()
    definirMentoria("marina", true)
    expect(usePrototipo.getState()).toMatchObject({ mentoraAtiva: false, equipes: { marina: { mentoria: false } } })
  })

  it("sem a equipe, os documentos enviados voltam ao preenchimento, sem os pareceres", async () => {
    const { deixarEquipe, usePrototipo } = await carregar()
    const antes = usePrototipo.getState().startups.caio.documentos
    deixarEquipe("caio")
    const { plano, requisitos, levantamento } = usePrototipo.getState().startups.caio.documentos
    expect(plano).toEqual({ ...antes.plano, situacao: "em-preenchimento", enviadoEm: null, pareceres: [] })
    expect(requisitos).toMatchObject({ situacao: "em-preenchimento", respostas: antes.requisitos.respostas })
    expect(levantamento).toEqual(antes.levantamento)
  })

  it("a conclusão guarda a primeira data, só existe com equipe e sai ao desfazer", async () => {
    const { concluirFase, desfazerFase, usePrototipo } = await carregar()
    const conclusoes = () => usePrototipo.getState().conclusoes
    concluirFase("caio", 3)
    expect(conclusoes().caio).toEqual({ ...CONCLUSOES.caio, 3: hojeMais(0) })
    concluirFase("caio", 1)
    expect(conclusoes().caio[1]).toBe(CONCLUSOES.caio[1])
    desfazerFase("caio", 1)
    expect(conclusoes().caio).toEqual({ 3: hojeMais(0) })
    expect(() => concluirFase("marina", 1)).toThrow("Esta equipe foi desfeita.")
    expect(conclusoes().marina).toEqual({})
  })

  it("com a equipe desfeita, as conclusões não voltam em outra equipe", async () => {
    const { criarEquipe, deixarEquipe, usePrototipo } = await carregar()
    deixarEquipe("caio")
    criarEquipe("caio")
    expect(usePrototipo.getState().conclusoes.caio).toEqual({})
  })

  it("a mudança feita em outra aba chega a esta", async () => {
    const { entrarComo, usePrototipo } = await carregar()
    entrarComo("helena")
    const registro = JSON.parse(localStorage.getItem(CHAVE)!)
    localStorage.setItem(CHAVE, JSON.stringify({ ...registro, state: { ...registro.state, mentoraAtiva: false } }))
    window.dispatchEvent(new StorageEvent("storage", { key: CHAVE }))
    expect(usePrototipo.getState()).toMatchObject({ sessao: "helena", mentoraAtiva: false })
  })
})

describe("registro no navegador", () => {
  // Gravado pelo código publicado antes da equipe, e não escrito à mão.
  const abrirPublicado = (mudanca = {}) => {
    const registro = JSON.parse(publicado.localStorage[CHAVE])
    for (const [chave, valor] of Object.entries(publicado.localStorage)) localStorage.setItem(chave, valor)
    localStorage.setItem(CHAVE, JSON.stringify({ ...registro, state: { ...registro.state, ...mudanca } }))
    for (const [chave, valor] of Object.entries(publicado.sessionStorage)) sessionStorage.setItem(chave, valor)
    // Os pareceres daquela versão não tinham id: cada um ganha o seu ao abrir.
    for (const { documentos } of Object.values<Jornada>(registro.state.startups))
      for (const { pareceres } of Object.values(documentos)) for (const parecer of pareceres) parecer.id = expect.any(String)
    return registro.state.startups
  }

  it("registro_da_versao_anterior_abre_com_os_documentos", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    const startups = abrirPublicado()
    expect(startups.marina).toMatchObject({ trilha: "tracao", documentos: { requisitos: { situacao: "ajustes" } } })
    const { escolherTrilha, usePrototipo } = await carregar()
    expect(usePrototipo.getState()).toEqual({ sessao: "marina", startups, equipes: { marina: null, caio: { colega: "integrante", mentoria: true } }, mentoraAtiva: true, conclusoes: CONCLUSOES, listas: listasIniciais() })
    escolherTrilha("marina", "tracao")
    expect((await carregar()).usePrototipo.getState().startups).toEqual(startups)
    // Os planos, inclusive o da demonstração antiga, continuam como a pessoa os deixou.
    for (const [chave, valor] of Object.entries(publicado.localStorage)) if (chave !== CHAVE) expect(localStorage.getItem(chave)).toBe(valor)
    vi.unstubAllEnvs()
  })

  const marina = { colega: null, mentoria: true }
  const caio = { colega: "representante", mentoria: false }
  const INICIAIS = { marina: null, caio: { colega: "integrante", mentoria: true } }
  it.each([
    ["equipes", { equipes: 5, mentoraAtiva: false }, { equipes: INICIAIS, mentoraAtiva: false }],
    ["equipes.marina", { equipes: { marina: "x", caio } }, { equipes: { marina: null, caio }, mentoraAtiva: true }],
    ["equipes.caio", { equipes: { marina, caio: { colega: "intruso" } } }, { equipes: { marina, caio: INICIAIS.caio }, mentoraAtiva: true }],
    ["mentoraAtiva", { equipes: { marina, caio }, mentoraAtiva: "sim" }, { equipes: { marina, caio }, mentoraAtiva: true }],
  ])("%s com defeito volta ao inicial, e o restante permanece", async (_, mudanca, esperado) => {
    const startups = abrirPublicado(mudanca)
    expect((await carregar()).usePrototipo.getState()).toEqual({ sessao: "marina", startups, conclusoes: CONCLUSOES, listas: listasIniciais(), ...esperado })
  })

  it.each([
    ["conclusoes", 5, CONCLUSOES],
    ["conclusoes.caio", { marina: { 3: "2026-12-01" }, caio: { 1: "ontem" } }, { marina: { 3: "2026-12-01" }, caio: CONCLUSOES.caio }],
  ])("%s com defeito volta ao inicial, e os documentos permanecem", async (_, conclusoes, esperado) => {
    const startups = abrirPublicado({ conclusoes })
    expect((await carregar()).usePrototipo.getState()).toMatchObject({ startups, conclusoes: esperado })
  })

  it("a lista com defeito volta à inicial, e a outra permanece", async () => {
    const marina = { versao: 3, itens: [], envios: [], alteracoes: [] }
    const link = { item: "Sonda", quantidade: 1, especificacoes: "", referencia: "", id: "1", pesquisadoEm: "2027-01-05T15:00:00.000Z", ofertas: [{ loja: "A", produto: "B", precoCentavos: 1, moeda: "BRL", link: "sem endereço" }] }
    const startups = abrirPublicado({ listas: { marina, caio: { ...marina, itens: [link] } } })
    expect((await carregar()).usePrototipo.getState()).toMatchObject({ startups, listas: { marina, caio: listasIniciais().caio } })
  })

  it("usuário que esta versão não conhece sai da sessão, e os documentos ficam depois de uma ação", async () => {
    const startups = abrirPublicado()
    sessionStorage.setItem("criarce:prototipo:sessao", "intruso")
    const { entrarComo, usePrototipo } = await carregar()
    expect(usePrototipo.getState()).toMatchObject({ sessao: null, startups })
    entrarComo("marina")
    expect(JSON.parse(localStorage.getItem(CHAVE)!).state.startups).toEqual(startups)
  })

  it.each([
    ["sem parecer", { pareceres: [] }],
    ["com data inválida", { enviadoEm: "ontem" }],
  ])("ajustes %s volta aos dados iniciais", async (_, mudanca) => {
    const { usePrototipo } = await carregar()
    const { startups } = usePrototipo.getState()
    startups.caio.documentos.plano = { ...startups.caio.documentos.plano, ...mudanca }
    localStorage.setItem(CHAVE, JSON.stringify({ state: { startups }, version: 1 }))
    const nova = await carregar()
    expect(nova.usePrototipo.getState().startups.caio.documentos.plano).toMatchObject({ enviadoEm: hojeMais(-3), pareceres: [{ prazo: hojeMais(10) }] })
  })

  it("cada aba tem o seu usuário, com os mesmos documentos", async () => {
    const { entrarComo, escolherTrilha } = await carregar()
    entrarComo("marina")
    escolherTrilha("marina", "tracao")
    expect((await carregar()).usePrototipo.getState().sessao).toBe("marina")
    sessionStorage.clear()
    const { usePrototipo } = await carregar()
    expect(usePrototipo.getState()).toMatchObject({ sessao: null, startups: { marina: { trilha: "tracao" } } })
  })

  it("sem cota, abre, segue na memória e avisa; quando volta a gravar, o aviso sai", async () => {
    const cheio = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("cheio", "QuotaExceededError")
    })
    const { entrarComo, escolherTrilha, useGravacao, usePrototipo } = await carregar()
    entrarComo("marina")
    escolherTrilha("marina", "tracao")
    expect(usePrototipo.getState().startups.marina.trilha).toBe("tracao")
    expect(useGravacao.getState().falhou).toBe(true)
    cheio.mockRestore()
    escolherTrilha("marina", "ideacao")
    expect(useGravacao.getState().falhou).toBe(false)
  })

  it("com o armazenamento bloqueado, os planos ficam na memória", async () => {
    vi.stubEnv("NEXT_PUBLIC_MODO_DEMO", "1")
    for (const nome of ["localStorage", "sessionStorage"] as const)
      vi.spyOn(window, nome, "get").mockImplementation(() => {
        throw new DOMException("bloqueado", "SecurityError")
      })
    const { entrarComo, useGravacao, usePrototipo } = await carregar()
    const { clientePlanos } = await import("@/features/plano/cliente-planos")
    entrarComo("caio")
    expect(usePrototipo.getState().sessao).toBe("caio")
    expect((await clientePlanos.obter("prototipo-caio")).nome).toBe("Maré Clara")
    expect(useGravacao.getState().falhou).toBe(true)
    vi.unstubAllEnvs()
  })

  it.each([
    ["JSON quebrado", "{"],
    ["formato antigo", JSON.stringify({ state: { usuario: "marina" }, version: 0 })],
    ["versão atual com dados inválidos", JSON.stringify({ state: { sessao: "intruso", startups: {} }, version: 1 })],
    ["valor solto", "5"],
  ])("%s volta aos dados iniciais", async (_, bruto) => {
    localStorage.setItem(CHAVE, bruto)
    const { usePrototipo } = await carregar()
    expect(usePrototipo.getState().sessao).toBeNull()
    expect(usePrototipo.getState().startups.caio.documentos.plano.situacao).toBe("ajustes")
  })

  it("plano do protótipo corrompido é recriado ao entrar; plano válido é mantido", async () => {
    const { entrarComo } = await carregar()
    entrarComo("marina")
    const editado = { ...plano("marina"), nome: "Editado" }
    localStorage.setItem("criarce:plano:prototipo-marina", JSON.stringify(editado))
    localStorage.setItem("criarce:plano:prototipo-caio", "{")
    entrarComo("caio")
    expect(plano("marina").nome).toBe("Editado")
    expect(plano("caio").nome).toBe("Maré Clara")
  })

  it("Recomeçar restaura só o protótipo e preserva planos da demonstração anterior", async () => {
    localStorage.setItem("criarce:plano:demo-1", "intocado")
    const { criarEquipe, deixarEquipe, encerrarAcesso, entrarComo, escolherTrilha, recomecar, usePrototipo } = await carregar()
    entrarComo("marina")
    escolherTrilha("marina", "tracao")
    criarEquipe("marina")
    deixarEquipe("caio")
    encerrarAcesso()
    localStorage.setItem("criarce:plano:prototipo-marina", JSON.stringify({ ...plano("marina"), nome: "Editado" }))
    recomecar()
    expect(usePrototipo.getState()).toMatchObject({
      sessao: null,
      startups: { marina: { trilha: null } },
      equipes: { marina: null, caio: { colega: "integrante", mentoria: true } },
      mentoraAtiva: true,
    })
    expect(plano("marina").nome).toBe("Horta Viva")
    expect(localStorage.getItem("criarce:plano:demo-1")).toBe("intocado")
  })
})
