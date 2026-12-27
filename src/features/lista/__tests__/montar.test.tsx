import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MontarListaDaApi } from "@/features/lista/components/MontarListaDaApi"
import { BASE, depois, enviados, gravarPorOutraJanela, ID_PLACA, ID_SENSOR, item, oferta, pedidos, pesquisado, PLACA, reiniciar, SENSOR, servidor } from "@/features/lista/__tests__/servidor-da-lista"
import { comToken, expirarSessao, responderToken } from "@/lib/__tests__/com-token"
import { renovarToken } from "@/lib/api"
import { lerPendencias } from "@/stores/pendencias"
import { descartarListas } from "@/stores/useListasStore"

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const PRECOS = (id: string) => `POST ${BASE}/itens/${id}/precos`
const PUT = `PUT ${BASE}`
const PESQUISANDO = "Pesquisando preços deste item. Isso pode levar até um minuto."
const SEM_RESULTADO = "Não encontramos preços para este item. Acrescente especificações ou um modelo e pesquise de novo."
const FALHA = "Não foi possível pesquisar agora. A lista não foi alterada."
const assign = vi.fn()

beforeEach(async () => {
  vi.stubGlobal("fetch", comToken(pedidos))
  responderToken(200)
  await renovarToken()
  vi.stubGlobal("location", { ...window.location, assign: assign.mockReset() })
  reiniciar(SENSOR, PLACA)
})
afterEach(() => {
  descartarListas()
  vi.unstubAllGlobals()
})

async function abrir() {
  const tela = render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <MontarListaDaApi startup="mare" />
    </QueryClientProvider>,
  )
  await screen.findByRole("heading", { level: 1, name: "Lista de Compras" })
  return tela
}
const painel = (numero: number) => within(screen.getByRole("region", { name: `Item ${numero}` }))
const campo = (numero: number, nome: string | RegExp) => painel(numero).getByRole("textbox", { name: nome })
const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome })
const clicar = (nome: string | RegExp) => userEvent.click(botao(nome))
const PESQUISAR = "Pesquisar preços com IA"

async function escrever(alvo: HTMLElement, texto: string) {
  await userEvent.clear(alvo)
  if (texto) await userEvent.type(alvo, texto)
}

/** Segura a resposta da rota até a função devolvida ser chamada. */
function segurar(rota: string, aoSoltar: () => { status: number; corpo?: unknown }) {
  let soltar = () => {}
  const espera = new Promise<void>((r) => (soltar = r))
  depois(rota, async (init) => {
    await Promise.race([espera, new Promise((_, falhar) => init.signal?.addEventListener("abort", () => falhar(new DOMException("Parou", "AbortError"))))])
    return aoSoltar()
  })
  return () => act(async () => soltar())
}

describe("edição e salvamento", () => {
  it("mostra a startup, os campos e as ofertas com loja, produto, preço e o endereço do link", async () => {
    await abrir()
    expect(screen.getByText("Maré Clara")).toBeInTheDocument()
    expect(campo(1, "Item")).toHaveValue("Sensor")
    expect(campo(1, "Quantidade")).toHaveValue("4")
    const [alfa] = painel(1).getAllByRole("listitem")
    for (const texto of ["Alfa", "Produto da Alfa"]) expect(within(alfa).getByText(texto)).toBeInTheDocument()
    expect(alfa).toHaveTextContent(/R\$\s18,90/)
    const link = within(alfa).getByRole("link", { name: "Ver em alfa.example, abre em outra aba" })
    expect(link).toHaveAttribute("href", "https://alfa.example/p")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
    expect(painel(1).getByText("Preços pesquisados em 5 de janeiro de 2027, no Google, por meio do Serper, sem o frete. Confira no site antes de comprar.")).toBeInTheDocument()
  })

  it("salva ao sair do campo, e não a cada letra", async () => {
    await abrir()
    await escrever(campo(2, "Quantidade"), "12")
    expect(enviados(PUT)).toHaveLength(0)
    await userEvent.tab()
    await screen.findByText(/^Salvo há/)
    expect(enviados(PUT)).toEqual([
      {
        corpo: {
          versao: 1,
          itens: [
            { id: ID_SENSOR, item: "Sensor", quantidade: 4, especificacoes: "", referencia: "" },
            { id: ID_PLACA, item: "Placa", quantidade: 12, especificacoes: "", referencia: "" },
          ],
        },
        chave: expect.stringMatching(/^[0-9a-f]{32}$/),
      },
    ])
    expect(painel(1).getAllByRole("listitem")).toHaveLength(2)
  })

  it("sair do campo sem mudar nada não grava", async () => {
    await abrir()
    await userEvent.click(campo(1, "Item"))
    await userEvent.tab()
    expect(enviados(PUT)).toHaveLength(0)
  })

  it("a falha mantém o texto, e a nova tentativa repete o mesmo envio antes do mais novo", async () => {
    await abrir()
    depois(PUT, () => Promise.reject(new TypeError("Failed to fetch")))
    await escrever(campo(2, "Item"), "Placa ESP32")
    await userEvent.tab()
    expect(await screen.findByText("Não salvo")).toBeInTheDocument()
    expect(campo(2, "Item")).toHaveValue("Placa ESP32")
    expect(lerPendencias()).toEqual([{ nome: "Lista de Compras de Maré Clara", href: "/mentor/mare/lista", em: "documento" }])
    await escrever(campo(2, "Quantidade"), "3")
    await userEvent.tab()
    await screen.findByText(/^Salvo há/)
    const [primeiro, repetido, novo] = enviados(PUT)
    expect(repetido).toEqual(primeiro)
    expect(novo.chave).not.toBe(primeiro.chave)
    expect(servidor.lista.itens[1]).toMatchObject({ item: "Placa ESP32", quantidade: 3 })
    expect(lerPendencias()).toEqual([])
  })

  it("um item sem nome fica na tela, com o erro no campo, e os demais são salvos", async () => {
    await abrir()
    await clicar("Adicionar item")
    expect(campo(3, "Item")).toHaveFocus()
    await userEvent.tab()
    expect(campo(3, "Item")).toHaveAccessibleDescription("Escreva o nome do item.")
    expect(campo(3, "Item")).toBeInvalid()
    await escrever(campo(2, "Item"), "")
    await escrever(campo(1, "Quantidade"), "5")
    await userEvent.tab()
    await waitFor(() => expect(servidor.lista.itens.map(({ item, quantidade }) => [item, quantidade])).toEqual([["Sensor", 5], ["Placa", 1]]))
    expect(campo(2, "Item")).toHaveValue("")
    expect(screen.queryByText(/^Salvo/)).not.toBeInTheDocument()
  })

  it.each([
    ["Quantidade", "0", "Informe um número inteiro, de 1 a 9.999."],
    ["Quantidade", "1,5", "Informe um número inteiro, de 1 a 9.999."],
    ["Quantidade", "10000", "Informe um número inteiro, de 1 a 9.999."],
    ["Quantidade", "", "Informe um número inteiro, de 1 a 9.999."],
  ])("em %s, %j é recusado com a explicação, sem gravar", async (nome, valor, erro) => {
    await abrir()
    await escrever(campo(1, nome), valor)
    await userEvent.tab()
    expect(campo(1, nome)).toHaveAccessibleDescription(erro)
    expect(enviados(PUT)).toHaveLength(0)
  })

  it("remover e adicionar mudam a lista salva", async () => {
    await abrir()
    await clicar("Remover o item 1: Sensor")
    await waitFor(() => expect(servidor.lista.itens.map(({ item }) => item)).toEqual(["Placa"]))
    await clicar("Adicionar item")
    await userEvent.type(campo(2, "Item"), "Caixa")
    await userEvent.tab()
    await waitFor(() => expect(servidor.lista.itens.map(({ item }) => item)).toEqual(["Placa", "Caixa"]))
  })

  it("mudar o item retira as ofertas, com o aviso, e mudar a quantidade não", async () => {
    await abrir()
    await escrever(campo(1, "Quantidade"), "9")
    await userEvent.tab()
    await screen.findByText(/^Salvo há/)
    expect(painel(1).getAllByRole("listitem")).toHaveLength(2)
    await userEvent.type(campo(1, "Especificações (opcional)"), "3,3 V")
    await userEvent.tab()
    expect(await painel(1).findByText("As ofertas saíram porque o item mudou. Pesquise de novo quando quiser.")).toBeInTheDocument()
    expect(painel(1).queryByRole("listitem")).not.toBeInTheDocument()
  })

  it("retirar uma oferta grava só a retirada", async () => {
    await abrir()
    await clicar("Retirar a oferta de Alfa: Sensor")
    await waitFor(() => expect(enviados(PUT)[0]?.corpo.itens[0].retiradas).toEqual(["https://alfa.example/p"]))
    await waitFor(() => expect(painel(1).getAllByRole("listitem")).toHaveLength(1))
    await userEvent.type(campo(1, "Quantidade"), "0")
    await userEvent.tab()
    await waitFor(() => expect(enviados(PUT)).toHaveLength(2))
    expect(enviados(PUT)[1].corpo.itens[0]).not.toHaveProperty("retiradas")
    expect(painel(1).queryByText(/As ofertas saíram/)).not.toBeInTheDocument()
  })

  it("com 50 itens, não oferece mais um", async () => {
    reiniciar(...Array.from({ length: 50 }, (_, i) => item(i.toString(16).padStart(32, "0"), `Item ${i}`)))
    await abrir()
    expect(botao("Adicionar item")).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByText("A lista tem até 50 itens.")).toBeInTheDocument()
  })
})

describe("lista mudada em outra janela", () => {
  const AVISO = "Esta lista mudou em outra janela. O seu texto está na tela e ainda não foi salvo."

  async function conflitar() {
    await abrir()
    gravarPorOutraJanela(SENSOR, { ...PLACA, item: "Placa de outra janela" })
    await escrever(campo(2, "Item"), "A minha placa")
    await userEvent.tab()
    expect(await screen.findByText(AVISO)).toBeInTheDocument()
    expect(campo(2, "Item")).toHaveValue("A minha placa")
  }

  it("Manter o meu grava o texto da pessoa sobre a versão lida", async () => {
    await conflitar()
    await clicar("Manter o meu")
    await waitFor(() => expect(servidor.lista.itens[1].item).toBe("A minha placa"))
    expect(enviados(PUT)[1].corpo.versao).toBe(2)
    expect(screen.queryByText(AVISO)).not.toBeInTheDocument()
  })

  it("Ver o texto salvo mostra o outro, só para leitura, e as duas saídas funcionam", async () => {
    await conflitar()
    await clicar("Ver o texto salvo")
    await waitFor(() => expect(campo(2, "Item")).toHaveValue("Placa de outra janela"))
    expect(campo(2, "Item")).toHaveAttribute("readonly")
    expect(botao("Enviar lista")).toHaveAttribute("aria-disabled", "true")
    await clicar("Voltar ao meu")
    expect(campo(2, "Item")).toHaveValue("A minha placa")
    await clicar("Ver o texto salvo")
    await clicar("Usar este texto")
    expect(campo(2, "Item")).toHaveValue("Placa de outra janela")
    expect(enviados(PUT)).toHaveLength(1)
    expect(lerPendencias()).toEqual([])
  })

  it("um preço gravado em outra janela não é conflito", async () => {
    await abrir()
    servidor.precos[ID_PLACA] = [oferta("Gama", 5000)]
    pesquisado(ID_PLACA)
    act(() => void window.dispatchEvent(new Event("visibilitychange")))
    expect(await painel(2).findByText("Gama")).toBeInTheDocument()
  })
})

describe("pesquisa de preços", () => {
  it("percorre só os itens sem ofertas, um por vez, com o andamento, e mostra as ofertas", async () => {
    const CAIXA = item("c".repeat(32), "Caixa")
    reiniciar(SENSOR, PLACA, CAIXA)
    await abrir()
    servidor.precos[ID_PLACA] = [oferta("Gama", 5000)]
    const soltar = segurar(PRECOS(ID_PLACA), () => (pesquisado(ID_PLACA), { status: 200, corpo: servidor.lista }))
    await clicar(PESQUISAR)
    expect(await painel(2).findByText(PESQUISANDO)).toBeInTheDocument()
    expect(botao("Parar")).toBeInTheDocument()
    expect(enviados(PRECOS(CAIXA.id))).toHaveLength(0)
    await soltar()
    expect(await painel(2).findByText("Gama")).toBeInTheDocument()
    expect(await painel(3).findByText(SEM_RESULTADO)).toBeInTheDocument()
    expect(enviados(PRECOS(ID_SENSOR))).toHaveLength(0)
    expect(botao(PESQUISAR)).toBeInTheDocument()
  })

  it("editar outro item durante a pesquisa mantém o que foi digitado e as ofertas que chegam", async () => {
    await abrir()
    servidor.precos[ID_PLACA] = [oferta("Gama", 5000)]
    const soltar = segurar(PRECOS(ID_PLACA), () => (pesquisado(ID_PLACA), { status: 200, corpo: servidor.lista }))
    await clicar(PESQUISAR)
    await painel(2).findByText(PESQUISANDO)
    await userEvent.type(campo(1, "Link ou modelo (opcional)"), "v1.2")
    await soltar()
    expect(await painel(2).findByText("Gama")).toBeInTheDocument()
    expect(campo(1, "Link ou modelo (opcional)")).toHaveValue("v1.2")
    expect(campo(1, "Link ou modelo (opcional)")).toHaveFocus()
    await userEvent.tab()
    await waitFor(() => expect(servidor.lista.itens[0].referencia).toBe("v1.2"))
    expect(painel(2).getByText("Gama")).toBeInTheDocument()
  })

  it("Parar cancela o pedido e relê a lista, e a nova tentativa usa a mesma chave", async () => {
    await abrir()
    segurar(PRECOS(ID_PLACA), () => ({ status: 200 }))
    await clicar(PESQUISAR)
    await painel(2).findByText(PESQUISANDO)
    pedidos.mockClear()
    await clicar("Parar")
    await waitFor(() => expect(enviados(`GET ${BASE}`)).toHaveLength(1))
    expect(painel(2).queryByText(PESQUISANDO)).not.toBeInTheDocument()
    expect(painel(2).queryByRole("alert")).not.toBeInTheDocument()
    await clicar("Pesquisar preços: Placa")
    await painel(2).findByText(SEM_RESULTADO)
  })

  it.each([
    [502, FALHA],
    [429, "Você chegou ao limite de pesquisas desta hora. Tente novamente mais tarde."],
    [409, "O item mudou durante a pesquisa. Pesquise de novo."],
  ])("a recusa %i interrompe, explica no item e mantém o que já foi encontrado", async (status, erro) => {
    const CAIXA = item("c".repeat(32), "Caixa")
    reiniciar(PLACA, SENSOR, CAIXA)
    await abrir()
    depois(PRECOS(ID_PLACA), () => ({ status, corpo: { erro }, retryAfter: status === 429 ? "60" : undefined }))
    await clicar(PESQUISAR)
    expect(await painel(1).findByRole("alert")).toHaveTextContent(erro)
    expect(enviados(PRECOS(CAIXA.id))).toHaveLength(0)
    expect(painel(2).getAllByRole("listitem")).toHaveLength(2)
    await clicar("Pesquisar preços: Placa")
    await painel(1).findByText(SEM_RESULTADO)
    const [primeira, segunda] = enviados(PRECOS(ID_PLACA))
    expect(segunda.chave).not.toBe(primeira.chave)
  })

  it("sem resposta, explica, e a nova tentativa repete a chave", async () => {
    await abrir()
    depois(PRECOS(ID_PLACA), () => Promise.reject(new TypeError("Failed to fetch")))
    await clicar("Pesquisar preços: Placa")
    expect(await painel(2).findByRole("alert")).toHaveTextContent(FALHA)
    await clicar("Pesquisar preços: Placa")
    await painel(2).findByText(SEM_RESULTADO)
    const [primeira, segunda] = enviados(PRECOS(ID_PLACA))
    expect(segunda.chave).toBe(primeira.chave)
  })

  it("grava o que falta antes de pesquisar", async () => {
    await abrir()
    await escrever(campo(2, "Item"), "Placa ESP32")
    await clicar(PESQUISAR)
    await painel(2).findByText(SEM_RESULTADO)
    const rotas = pedidos.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${url}`)
    expect(rotas.indexOf(PUT)).toBeLessThan(rotas.indexOf(PRECOS(ID_PLACA)))
  })

  it("antes da primeira pesquisa, pede a autorização e diz o que é enviado", async () => {
    servidor.assistente.consentido = false
    await abrir()
    await clicar(PESQUISAR)
    const dialogo = within(await screen.findByRole("dialog", { name: PESQUISAR }))
    expect(dialogo.getByText(/^Para pesquisar preços, o CriarCE envia o item, as especificações e o link ou modelo à OpenAI/)).toBeInTheDocument()
    await userEvent.click(dialogo.getByRole("button", { name: "Agora não" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
    expect(enviados(PRECOS(ID_PLACA))).toHaveLength(0)
    await clicar(PESQUISAR)
    await userEvent.click(await screen.findByRole("button", { name: "Concordo e continuar" }))
    await painel(2).findByText(SEM_RESULTADO)
    expect(enviados("POST /api/assistente")).toMatchObject([{ corpo: { versao: 2 } }])
    await clicar("Retirar autorização")
    await waitFor(() => expect(screen.queryByRole("button", { name: "Retirar autorização" })).not.toBeInTheDocument())
    expect(servidor.assistente.consentido).toBe(false)
  })

  it("sem a pesquisa no servidor, as ações não existem, e a lista é enviada assim mesmo", async () => {
    servidor.assistente.disponivel = false
    await abrir()
    expect(screen.queryByRole("button", { name: /Pesquisar/ })).not.toBeInTheDocument()
    await clicar("Enviar lista")
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Enviar lista" }))
    await waitFor(() => expect(servidor.lista.enviadaEm).not.toBeNull())
  })
})

describe("envio", () => {
  it("a confirmação diz a startup, o total e quantos seguem sem preços; o foco vai para o aviso", async () => {
    await abrir()
    await clicar("Enviar lista")
    const dialogo = within(await screen.findByRole("dialog", { name: "Enviar a lista à Maré Clara?" }))
    expect(dialogo.getByText("A equipe passa a ver os 2 itens e as ofertas. Um item segue sem preços. Você pode atualizar a lista depois, e esta continua à vista da startup.")).toBeInTheDocument()
    await userEvent.click(dialogo.getByRole("button", { name: "Enviar lista" }))
    const aviso = await screen.findByText("Lista enviada à Maré Clara.")
    await waitFor(() => expect(aviso).toHaveFocus())
    expect(enviados(`POST ${BASE}/envios`)).toEqual([{ corpo: { versao: 1 }, chave: expect.any(String) }])
  })

  it("salva o que falta antes de perguntar e, com um item por corrigir, leva até ele", async () => {
    await abrir()
    await escrever(campo(2, "Quantidade"), "7")
    await clicar("Adicionar item")
    await clicar("Enviar lista")
    await waitFor(() => expect(campo(3, "Item")).toHaveFocus())
    expect(campo(3, "Item")).toBeInvalid()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await clicar("Remover o item 3")
    await clicar("Enviar lista")
    await screen.findByRole("dialog")
    expect(servidor.lista.itens[1].quantidade).toBe(7)
  })

  it("sem itens, explica", async () => {
    reiniciar()
    await abrir()
    await clicar("Enviar lista")
    expect(await screen.findByRole("alert")).toHaveTextContent("Inclua ao menos um item antes de enviar.")
  })

  it("se a lista mudou em outra janela, mostra a atual e pede a conferência", async () => {
    await abrir()
    gravarPorOutraJanela(SENSOR)
    await clicar("Enviar lista")
    expect(await screen.findByRole("alert")).toHaveTextContent("Esta lista mudou em outra janela. Confira os itens antes de enviar.")
    expect(screen.queryByRole("region", { name: "Item 2" })).not.toBeInTheDocument()
  })

  it("a recusa do servidor aparece na confirmação, e a falha de rede repete a chave", async () => {
    await abrir()
    depois(`POST ${BASE}/envios`, () => Promise.reject(new TypeError("Failed to fetch")), () => ({ status: 409, corpo: { erro: "Esta lista já foi enviada.", motivo: "lista_ja_enviada" } }))
    await clicar("Enviar lista")
    const dialogo = within(await screen.findByRole("dialog"))
    const confirmar = dialogo.getByRole("button", { name: "Enviar lista" })
    await userEvent.click(confirmar)
    expect(await dialogo.findByRole("alert")).toHaveTextContent("Não foi possível concluir.")
    await userEvent.click(confirmar)
    await waitFor(() => expect(dialogo.getByRole("alert")).toHaveTextContent("Esta lista já foi enviada."))
    const [primeiro, segundo] = enviados(`POST ${BASE}/envios`)
    expect(segundo.chave).toBe(primeiro.chave)
  })
})

describe("histórico", () => {
  it("mostra cada mudança com o valor anterior, o novo, a autoria e a hora, e traz a página seguinte", async () => {
    const data = new Date(2027, 0, 5, 14, 30).toISOString()
    const de = (versao: number, acao: "itens" | "precos" | "oferta" | "envio" | "pedido", mudancas: object[]) => ({ versao, acao, autoria: "Helena Prado", data, mudancas })
    servidor.historicos = {
      "": {
        alteracoes: [
          de(6, "precos", [{ tipo: "preco", item: "Sensor", campo: "Alfa", antes: "R$ 19,90", depois: "R$ 18,90" }]),
          de(5, "envio", [{ tipo: "envio", item: "", depois: "2" }]),
          de(4, "itens", [
            { tipo: "campo", item: "Placa", campo: "quantidade", antes: "1", depois: "2" },
            { tipo: "campo", item: "Placa", campo: "referencia", antes: "", depois: "v2" },
            { tipo: "retirado", item: "Caixa" },
          ]),
          de(3, "oferta", [{ tipo: "oferta", item: "Sensor", campo: "Beta", antes: "R$ 24,50" }]),
        ],
        proxima: 3,
      } as never,
      "antes=3": { alteracoes: [de(1, "itens", [{ tipo: "incluido", item: "Sensor" }])], proxima: null } as never,
    }
    await abrir()
    await clicar("Ver histórico")
    const historico = within(await screen.findByRole("region", { name: "Histórico de alterações" }))
    await waitFor(() => expect(historico.getAllByRole("listitem")).toHaveLength(6))
    expect(historico.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Preço de Sensor, AlfaDe R$ 19,90 para R$ 18,90, em nova pesquisaHelena Prado, 5 de janeiro de 2027, 14:30",
      "Lista enviada à startup2 itensHelena Prado, 5 de janeiro de 2027, 14:30",
      "Quantidade de PlacaDe 1 para 2Helena Prado, 5 de janeiro de 2027, 14:30",
      "Link ou modelo de PlacaIncluído: v2Helena Prado, 5 de janeiro de 2027, 14:30",
      "Item removido: CaixaHelena Prado, 5 de janeiro de 2027, 14:30",
      "Oferta para Sensor, BetaRetirada. O preço era R$ 24,50Helena Prado, 5 de janeiro de 2027, 14:30",
    ])
    await clicar("Ver alterações anteriores")
    await historico.findByText("Item incluído: Sensor")
    expect(screen.queryByRole("button", { name: "Ver alterações anteriores" })).not.toBeInTheDocument()
  })

  it("a falha não aparece como histórico vazio", async () => {
    await abrir()
    depois(`GET ${BASE}/historico`, ...Array.from({ length: 4 }, () => () => ({ status: 503 })))
    servidor.historicos[""] = { alteracoes: [], proxima: null }
    await clicar("Ver histórico")
    expect(await screen.findByText("Não foi possível carregar o histórico.")).toBeInTheDocument()
    await clicar("Tentar novamente")
    expect(await screen.findByText("Nenhuma alteração ainda.")).toBeInTheDocument()
  })
})

describe("acesso e sessão", () => {
  it("sem o vínculo, diz que não há acesso e não mostra a lista", async () => {
    servidor.acesso = false
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MontarListaDaApi startup="mare" />
      </QueryClientProvider>,
    )
    expect(await screen.findByRole("alert")).toHaveTextContent("Sua conta não tem acesso a esta startup.")
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })

  it("com o vínculo encerrado durante a edição, a recusa tira a lista da tela", async () => {
    await abrir()
    servidor.acesso = false
    await escrever(campo(2, "Item"), "Outra")
    await userEvent.tab()
    expect(await screen.findByText("Sua conta não tem acesso a esta startup.")).toBeInTheDocument()
    expect(lerPendencias()).toEqual([])
  })

  it("a sessão expirada mantém o que foi digitado e oferece a entrada em outra aba", async () => {
    await abrir()
    pedidos.mockImplementationOnce(async () => ({ ok: false, status: 401, headers: new Headers(), json: async () => ({}) }))
    expirarSessao()
    await escrever(campo(2, "Item"), "Outra")
    await userEvent.tab()
    expect(await screen.findByText(/Sua sessão expirou, e há texto que ainda não foi salvo/)).toBeInTheDocument()
    expect(campo(2, "Item")).toHaveValue("Outra")
    expect(assign).not.toHaveBeenCalled()
  })

  it("ao sair da tela, grava o que falta", async () => {
    const { unmount } = await abrir()
    await escrever(campo(2, "Item"), "Outra")
    unmount()
    await waitFor(() => expect(servidor.lista.itens[1].item).toBe("Outra"))
    await waitFor(() => expect(lerPendencias()).toEqual([]))
  })
})
