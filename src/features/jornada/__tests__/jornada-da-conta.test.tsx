import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState, type ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { atender, enviados, fetchMock, jornada, resposta, servidor } from "@/features/jornada/__tests__/api-falsa"
import { JornadaDaConta } from "@/features/jornada/components/JornadaDaConta"
import { TelaBoasVindas } from "@/features/jornada/components/TelaBoasVindas"
import { TelaTrilha } from "@/features/jornada/components/TelaTrilha"
import { planoPadrao } from "@/features/plano/schema"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { usePlanStore } from "@/stores/usePlanStore"

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign })
  fetchMock.mockReset().mockImplementation(atender)
  for (const espiao of [assign, push, replace]) espiao.mockReset()
  Object.assign(servidor, { jornada: null, nomeSugerido: null, equipe: null })
  usePlanStore.setState(usePlanStore.getInitialState())
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  onlineManager.setOnline(true)
})

// As repetições continuam, só que sem espera.
const novoCliente = () => new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
const abrir = (tela: ReactNode, client = novoCliente()) =>
  render(
    <QueryClientProvider client={client}>
      <JornadaDaConta>{tela}</JornadaDaConta>
    </QueryClientProvider>,
  )

const campo = (name: string) => screen.findByRole("textbox", { name })
const fala = () => screen.getByText("Ivo Criativo").nextElementSibling
const continuar = () => userEvent.click(screen.getByRole("button", { name: "Continuar" }))
const semSessao = () => {
  expirarSessao()
  fetchMock.mockImplementation(async () => resposta(401))
}
const adiarLeitura = () => {
  let responder: (r: ReturnType<typeof resposta>) => void
  fetchMock.mockImplementationOnce(() => new Promise((r) => (responder = r)))
  return (corpo: unknown) => act(async () => responder(resposta(200, corpo)))
}

describe("leitura da jornada", () => {
  it("antes da resposta, mostra o carregamento e não redireciona", async () => {
    const responder = adiarLeitura()
    abrir(<TelaTrilha />)
    expect(screen.getByRole("status")).toHaveTextContent("Carregando sua jornada")
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
    await responder({ jornada, nomeSugerido: null, equipe: null })
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Em qual momento a sua startup está hoje?")
    expect(replace).not.toHaveBeenCalled()
  })

  it("com o servidor fora do ar, avisa sem redirecionar, e Tentar novamente recupera", async () => {
    servidor.jornada = jornada
    fetchMock.mockImplementation(async () => resposta(503))
    abrir(<TelaTrilha />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar sua jornada.")
    expect(replace).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
    fetchMock.mockImplementation(atender)
    await userEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Em qual momento a sua startup está hoje?")
    expect(replace).not.toHaveBeenCalled()
  })

  it("durante a nova tentativa, o aviso e o botão permanecem, inativo e com o foco", async () => {
    fetchMock.mockImplementation(async () => resposta(503))
    abrir(<TelaTrilha />)
    const botao = await screen.findByRole("button", { name: "Tentar novamente" })
    fetchMock.mockClear()
    const responder = adiarLeitura()
    await userEvent.click(botao)
    await waitFor(() => expect(botao).toHaveAttribute("aria-disabled", "true"))
    expect(botao).toBeInTheDocument()
    expect(botao).toHaveFocus()
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar sua jornada.")
    await userEvent.keyboard("{Enter}")
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await responder({ jornada, nomeSugerido: null, equipe: null })
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Em qual momento a sua startup está hoje?")
  })

  it("se a nova tentativa também falhar, o botão volta a valer, com o foco", async () => {
    fetchMock.mockImplementation(async () => resposta(503))
    abrir(<TelaTrilha />)
    const botao = await screen.findByRole("button", { name: "Tentar novamente" })
    fetchMock.mockClear()
    await userEvent.click(botao)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4))
    await waitFor(() => expect(botao).not.toHaveAttribute("aria-disabled", "true"))
    expect(botao).toHaveFocus()
  })

  it("sem conexão na primeira leitura, avisa; quando a rede volta, a jornada abre", async () => {
    servidor.jornada = jornada
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    onlineManager.setOnline(false)
    abrir(<TelaTrilha />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar sua jornada.")
    fetchMock.mockImplementation(atender)
    act(() => onlineManager.setOnline(true))
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Em qual momento a sua startup está hoje?")
    expect(replace).not.toHaveBeenCalled()
  })

  it("com a sessão expirada, leva à entrada sem repetir a consulta", async () => {
    semSessao()
    abrir(<TelaBoasVindas />)
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith("/entrar"))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
  })

  it("com a sessão expirada e um plano por salvar, avisa em vez de navegar", async () => {
    const plano = { ...planoPadrao("Teste"), id: "p1" }
    usePlanStore.getState().hidratar(plano)
    usePlanStore.getState().atualizarSecao("capa", { ...plano.capa, empresa: "Pendente" })
    semSessao()
    abrir(<TelaBoasVindas />)
    expect(await screen.findByRole("link", { name: "Voltar ao plano" })).toHaveAttribute("href", "/planos/p1/capa")
    expect(assign).not.toHaveBeenCalled()
  })

  it.each([
    ["sessão expirada", semSessao],
    ["servidor fora do ar", () => fetchMock.mockImplementation(async () => resposta(503))],
  ])("uma releitura com %s mantém o formulário e o texto digitado", async (_caso, falhar) => {
    const client = novoCliente()
    abrir(<TelaBoasVindas />, client)
    await userEvent.type(await campo("Cidade"), "Sobral")
    falhar()
    await act(() => client.refetchQueries({ queryKey: ["jornada"] }))
    // O Query avisa a tela num timer: sem esta espera o teste olharia antes do novo render.
    await act(() => new Promise((r) => setTimeout(r, 20)))
    expect(client.getQueryState(["jornada"])?.status).toBe("error")
    expect(screen.getByRole("textbox", { name: "Cidade" })).toHaveValue("Sobral")
    expect(assign).not.toHaveBeenCalled()
  })
})

describe("boas-vindas da conta", () => {
  const preencher = async () => {
    await userEvent.type(await campo("Nome"), "Marina Lopes")
    await userEvent.type(await campo("Nome da startup"), "Horta Viva")
    await userEvent.type(await campo("Seu papel na startup"), "Fundadora")
    await userEvent.type(await campo("Cidade"), "Sobral")
    await userEvent.click(screen.getByRole("checkbox"))
  }

  it("o nome sugerido preenche o campo, e a apresentação do Ivo só muda ao sair dele", async () => {
    servidor.nomeSugerido = "Marina Lopes"
    abrir(<TelaBoasVindas />)
    expect(await campo("Nome")).toHaveValue("Marina Lopes")
    expect(fala()).toHaveTextContent("Para começar, como podemos chamar você?")
    // O título tem o foco ao abrir: sair dele não é sair do campo.
    await userEvent.tab()
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveFocus()
    expect(fala()).toHaveTextContent("Para começar, como podemos chamar você?")
    await userEvent.tab()
    expect(fala()).toHaveTextContent("Prazer, Marina!")
  })

  it("com perfil gravado, o nome dele vale mais que o sugerido", async () => {
    Object.assign(servidor, { jornada, nomeSugerido: "M. Lopes" })
    abrir(<TelaBoasVindas />)
    expect(await campo("Nome")).toHaveValue("Marina Lopes")
    expect(fala()).toHaveTextContent("Prazer, Marina!")
  })

  it("quem chega a uma equipe com trilha encontra os dados dela, sabe que valem para todos e vai direto ao mapa", async () => {
    servidor.equipe = { startup: "Maré Clara", cidade: "Fortaleza", trilha: "tracao" }
    const client = novoCliente()
    abrir(<TelaBoasVindas />, client)
    expect(await campo("Nome da startup")).toHaveValue("Maré Clara")
    expect(screen.getByRole("textbox", { name: "Cidade" })).toHaveValue("Fortaleza")
    for (const nome of ["Nome da startup", "Cidade"]) expect(screen.getByRole("textbox", { name: nome })).toHaveAccessibleDescription("Vale para toda a equipe.")
    expect(screen.getByRole("textbox", { name: "Telefone" })).toHaveAccessibleDescription("Opcional, com DDD.")
    expect(screen.queryByText(/^Passo/)).not.toBeInTheDocument()
    await userEvent.type(await campo("Nome"), "Bia Rocha")
    await userEvent.type(await campo("Seu papel na startup"), "Vendas")
    await userEvent.type(await campo("Nome da startup"), " Azul")
    await userEvent.click(screen.getByRole("checkbox"))
    await continuar()
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/jornada"))
    const perfil = { nome: "Bia Rocha", startup: "Maré Clara Azul", papel: "Vendas", cidade: "Fortaleza", telefone: "", maiorDeIdade: true }
    expect(enviados()).toEqual([{ perfil, trilha: "tracao" }])
    // A tela seguinte não pode encontrar o nome antigo da startup.
    expect(client.getQueryData(["jornada"])).toMatchObject({ equipe: { startup: "Maré Clara Azul", cidade: "Fortaleza", trilha: "tracao" } })
  })

  it("em uma equipe ainda sem trilha, o passo aparece, e a escolha vem em seguida", async () => {
    Object.assign(servidor, { jornada, equipe: { startup: "Horta Viva", cidade: "Sobral", trilha: null } })
    abrir(<TelaBoasVindas />)
    expect(await campo("Cidade")).toHaveAccessibleDescription("Vale para toda a equipe.")
    expect(screen.getByText("Passo 1 de 2")).toBeInTheDocument()
    await continuar()
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/jornada/trilha"))
  })

  it("sem equipe, nada diz que o dado vale para outras pessoas", async () => {
    abrir(<TelaBoasVindas />)
    expect(await campo("Cidade")).not.toHaveAccessibleDescription()
    expect(screen.getByText("Passo 1 de 2")).toBeInTheDocument()
  })

  it("com falha de rede, avisa, mantém os campos, e a segunda tentativa grava", async () => {
    abrir(<TelaBoasVindas />)
    await preencher()
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    await continuar()
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar. Confira a conexão e tente novamente.")
    expect(screen.getByRole("textbox", { name: "Cidade" })).toHaveValue("Sobral")
    expect(push).not.toHaveBeenCalled()

    fetchMock.mockImplementation(atender)
    await continuar()
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/jornada/trilha"))
    expect(enviados()).toEqual([jornada])
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("sem conexão no navegador, avisa em vez de esperar a rede voltar", async () => {
    abrir(<TelaBoasVindas />)
    await preencher()
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"))
    onlineManager.setOnline(false)
    await continuar()
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar.")
  })

  it("com a sessão expirada, oferece a entrada em outra aba e mantém os campos", async () => {
    abrir(<TelaBoasVindas />)
    await preencher()
    semSessao()
    await continuar()
    const aviso = await screen.findByRole("alert")
    expect(aviso).toHaveTextContent("Sua sessão expirou. Entre de novo em outra aba e tente novamente aqui.")
    expect(within(aviso).getByRole("link", { name: "Entrar em outra aba" })).toHaveAttribute("target", "_blank")
    expect(screen.getByRole("textbox", { name: "Nome" })).toHaveValue("Marina Lopes")
    expect(assign).not.toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it("se outra conta entrar em outra aba, avisa, mantém os campos e não envia", async () => {
    responderToken(200, "token-a", "conta-a")
    await renovarToken()
    abrir(<TelaBoasVindas />)
    await preencher()
    // Só o relógio: com os timers falsos, o userEvent ficaria parado.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 600_000 })
    responderToken(200, "token-b", "conta-b")
    await continuar()
    expect(await screen.findByRole("alert")).toHaveTextContent("Sua sessão expirou.")
    await continuar()
    expect(screen.getByRole("textbox", { name: "Cidade" })).toHaveValue("Sobral")
    expect(enviados()).toEqual([])
    expect(servidor.jornada).toBeNull()
    expect(push).not.toHaveBeenCalled()
  })

  it("durante o envio, Continuar fica desativado sem perder o foco, e repetir a tecla não reenvia", async () => {
    abrir(<TelaBoasVindas />)
    await preencher()
    const responder = adiarLeitura()
    await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    const botao = screen.getByRole("button", { name: "Continuar" })
    await waitFor(() => expect(botao).toHaveAttribute("aria-disabled", "true"))
    expect(botao).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await responder({ jornada: null, nomeSugerido: null, equipe: null })
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(enviados()).toEqual([jornada])
  })

  it("depois de gravar e antes da troca de tela, um segundo envio não sai", async () => {
    abrir(<TelaBoasVindas />)
    await preencher()
    await continuar()
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(screen.getByRole("button", { name: "Continuar" })).toHaveAttribute("aria-disabled", "true")
    await continuar()
    await userEvent.type(await campo("Cidade"), "{Enter}")
    expect(enviados()).toEqual([jornada])
    expect(push).toHaveBeenCalledTimes(1)
  })

  it("telefone com mais de 30 caracteres é recusado na tela, como na API", async () => {
    abrir(<TelaBoasVindas />)
    await preencher()
    await userEvent.type(await campo("Telefone"), `(88) 99999-${" ".repeat(20)}0000`)
    await continuar()
    expect(await screen.findByText("Informe o telefone com DDD, com 10 ou 11 dígitos.")).toBeInTheDocument()
    expect(enviados()).toEqual([])
  })

  it("a tela seguinte já encontra o perfil recém-gravado", async () => {
    function Rotas() {
      const [caminho, setCaminho] = useState("/jornada/boas-vindas")
      push.mockImplementation(setCaminho)
      return caminho === "/jornada/trilha" ? <TelaTrilha /> : <TelaBoasVindas />
    }
    abrir(<Rotas />)
    await preencher()
    await continuar()
    expect(await screen.findByRole("heading", { level: 1, name: "Em qual momento a sua startup está hoje?" })).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })
})

describe("perfil aberto enquanto a jornada muda em outro lugar", () => {
  const equipe = { startup: "Maré Clara", cidade: "Fortaleza", trilha: "tracao" as const }
  const naEquipe = { perfil: { ...jornada.perfil, startup: "Maré Clara", cidade: "Fortaleza" }, trilha: "tracao" as const }
  const telefone = "85999990000"
  const mudarTelefone = async () => userEvent.type(await campo("Telefone"), telefone)
  const enviado = async () => {
    await continuar()
    await waitFor(() => expect(push).toHaveBeenCalledOnce())
    expect(enviados()).toHaveLength(1)
    return enviados()[0]
  }

  it("quem entrou na equipe e muda o telefone não troca a startup nem a cidade dela", async () => {
    servidor.jornada = jornada
    abrir(<TelaBoasVindas />)
    await mudarTelefone()
    Object.assign(servidor, { equipe, jornada: naEquipe })
    expect(await enviado()).toEqual({ ...naEquipe, perfil: { ...naEquipe.perfil, telefone } })
  })

  it("quem saiu da equipe e muda o telefone continua com a própria startup e a própria cidade", async () => {
    Object.assign(servidor, { equipe, jornada: naEquipe })
    abrir(<TelaBoasVindas />)
    await mudarTelefone()
    Object.assign(servidor, { equipe: null, jornada })
    expect(await enviado()).toEqual({ ...jornada, perfil: { ...jornada.perfil, telefone } })
  })

  it("mudar o telefone não desfaz o nome que uma colega trocou, mesmo já relido por esta aba", async () => {
    Object.assign(servidor, { equipe, jornada: naEquipe })
    const client = novoCliente()
    abrir(<TelaBoasVindas />, client)
    await mudarTelefone()
    const perfil = { ...naEquipe.perfil, startup: "Maré Alta" }
    Object.assign(servidor, { equipe: { ...equipe, startup: "Maré Alta" }, jornada: { ...naEquipe, perfil } })
    await act(() => client.refetchQueries({ queryKey: ["jornada"] }))
    expect(await enviado()).toEqual({ ...naEquipe, perfil: { ...perfil, telefone } })
  })

  it("no primeiro acesso, vai o perfil inteiro, com o nome sugerido que ninguém tocou", async () => {
    servidor.nomeSugerido = "Marina Lopes"
    abrir(<TelaBoasVindas />)
    await userEvent.type(await campo("Nome da startup"), "Horta Viva")
    await userEvent.type(await campo("Seu papel na startup"), "Fundadora")
    await userEvent.type(await campo("Cidade"), "Sobral")
    await userEvent.click(screen.getByRole("checkbox"))
    expect(await enviado()).toEqual(jornada)
  })

  it("se a jornada não existe mais na releitura, vai o perfil inteiro", async () => {
    Object.assign(servidor, { equipe, jornada: naEquipe })
    abrir(<TelaBoasVindas />)
    await mudarTelefone()
    Object.assign(servidor, { equipe: null, jornada: null })
    expect(await enviado()).toEqual({ perfil: { ...naEquipe.perfil, telefone }, trilha: null })
  })

  describe("primeiro perfil de quem já está na equipe", () => {
    const pessoal = { nome: "Bia Rocha", papel: "Vendas", telefone: "", maiorDeIdade: true }
    const preencherPessoal = async () => {
      servidor.equipe = equipe
      abrir(<TelaBoasVindas />)
      await userEvent.type(await campo("Nome"), pessoal.nome)
      await userEvent.type(await campo("Seu papel na startup"), pessoal.papel)
      await userEvent.click(screen.getByRole("checkbox"))
    }

    it("a startup e a cidade que uma colega trocou permanecem", async () => {
      await preencherPessoal()
      servidor.equipe = { startup: "Maré Alta", cidade: "Crato", trilha: "ideacao" }
      expect(await enviado()).toEqual({ perfil: { ...pessoal, startup: "Maré Alta", cidade: "Crato" }, trilha: "ideacao" })
    })

    it("a startup alterada neste formulário vale, e a cidade trocada pela colega permanece", async () => {
      await preencherPessoal()
      await userEvent.type(await campo("Nome da startup"), " Azul")
      servidor.equipe = { ...equipe, startup: "Maré Alta", cidade: "Crato" }
      expect(await enviado()).toEqual({ perfil: { ...pessoal, startup: "Maré Clara Azul", cidade: "Crato" }, trilha: "tracao" })
    })

    it("fora da equipe ao gravar, vai o perfil inteiro como está na tela, sem a trilha dela", async () => {
      await preencherPessoal()
      servidor.equipe = null
      expect(await enviado()).toEqual({ perfil: { ...pessoal, startup: "Maré Clara", cidade: "Fortaleza" }, trilha: null })
    })
  })

  it.each(["Sobral", "Sobral "])("campo devolvido ao valor inicial (%j) não conta como alterado, e enviar sem mudança segue adiante", async (valor) => {
    servidor.jornada = jornada
    abrir(<TelaBoasVindas />)
    await userEvent.clear(await campo("Cidade"))
    await userEvent.type(await campo("Cidade"), valor)
    Object.assign(servidor, { equipe, jornada: naEquipe })
    expect(await enviado()).toEqual(naEquipe)
  })

  it("a recusa de quem saiu durante a gravação aparece com o texto do servidor", async () => {
    const erro = "Você não participa mais desta equipe. O texto não foi gravado."
    Object.assign(servidor, { equipe, jornada: naEquipe })
    abrir(<TelaBoasVindas />)
    await mudarTelefone()
    fetchMock.mockImplementation(async (url, init) => (init?.method === "PUT" ? resposta(409, { erro, motivo: "fora_da_equipe" }) : atender(url, init)))
    await continuar()
    expect((await screen.findByRole("alert")).textContent).toBe(erro)
    expect(push).not.toHaveBeenCalled()
  })
})

describe("trilha da conta", () => {
  const seguir = () => userEvent.click(screen.getByRole("button", { name: "Seguir em Tração" }))

  it("sem perfil, leva às boas-vindas", async () => {
    abrir(<TelaTrilha />)
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/jornada/boas-vindas"))
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })

  it("na primeira visita nenhuma vem marcada; escolher grava e leva ao mapa", async () => {
    servidor.jornada = jornada
    abrir(<TelaTrilha />)
    await screen.findByRole("heading", { level: 1 })
    expect(screen.queryByText("Trilha atual")).not.toBeInTheDocument()
    await seguir()
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/jornada"))
    expect(enviados()).toEqual([{ ...jornada, trilha: "tracao" }])
    // A troca de tela ainda não aconteceu: um segundo clique não repete o envio.
    await seguir()
    expect(screen.getByRole("button", { name: "Seguir em Ideação" })).toHaveAttribute("aria-disabled", "true")
    expect(enviados()).toHaveLength(1)
  })

  it.each([
    ["com equipe", { startup: "Horta Viva", cidade: "Sobral", trilha: null }, 1],
    ["sem equipe", null, 0],
  ])("%s, a tela diz ou não que a trilha vale para todos", async (_caso, equipe, vezes) => {
    Object.assign(servidor, { jornada, equipe })
    abrir(<TelaTrilha />)
    await screen.findByRole("heading", { level: 1 })
    expect(screen.queryAllByText("A trilha vale para toda a equipe.")).toHaveLength(vezes)
  })

  it("a trilha gravada recebe Trilha atual", async () => {
    servidor.jornada = { ...jornada, trilha: "ideacao" }
    abrir(<TelaTrilha />)
    expect((await screen.findByText("Trilha atual")).closest("article")).toHaveTextContent("Ideação e Desenvolvimento")
  })

  it("uma falha aparece no cartão escolhido, e a segunda tentativa grava", async () => {
    servidor.jornada = jornada
    abrir(<TelaTrilha />)
    await screen.findByRole("heading", { level: 1 })
    fetchMock.mockImplementation(async () => resposta(503))
    await seguir()
    const aviso = await screen.findByRole("alert")
    expect(aviso).toHaveTextContent("Não foi possível salvar. Confira a conexão e tente novamente.")
    expect(aviso.closest("article")).toHaveTextContent("Operação e Tração")
    fetchMock.mockImplementation(atender)
    await seguir()
    await waitFor(() => expect(push).toHaveBeenCalledExactlyOnceWith("/jornada"))
  })

  it("uma releitura pedida antes da gravação não traz a trilha antiga de volta", async () => {
    servidor.jornada = { ...jornada, trilha: "ideacao" }
    const client = novoCliente()
    abrir(<TelaTrilha />, client)
    await screen.findByText("Trilha atual")
    const responder = adiarLeitura()
    const releitura = act(() => client.refetchQueries({ queryKey: ["jornada"] }))
    await seguir()
    await waitFor(() => expect(push).toHaveBeenCalled())
    await responder({ jornada: { ...jornada, trilha: "ideacao" }, nomeSugerido: null, equipe: null })
    await releitura
    expect(client.getQueryData(["jornada"])).toMatchObject({ jornada: { trilha: "tracao" } })
  })
})
