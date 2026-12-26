import { cloneElement, type ReactElement, type ReactNode } from "react"
import { act, fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import PlanoLayout from "@/app/(dashboard)/planos/[id]/layout"
import { ComQuery } from "@/features/__tests__/com-query"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioSazonalidade } from "@/features/financeiro/components/FormularioSazonalidade"
import { clientePlanos, lerPlanoLocal } from "@/features/plano/cliente-planos"
import { GuardaPrototipo } from "@/features/prototipo/components/GuardaPrototipo"
import { AvaliacoesDoPrototipo } from "@/features/prototipo/components/AvaliacoesDoPrototipo"
import { AvaliarDoPrototipo } from "@/features/prototipo/components/AvaliarDoPrototipo"
import { EnvioDoPrototipo } from "@/features/prototipo/components/EnvioDoPrototipo"
import { ParecerDoPrototipo } from "@/features/prototipo/components/ParecerDoPrototipo"
import { PreenchimentoDoPrototipo } from "@/features/prototipo/components/PreenchimentoDoPrototipo"
import { RelatorioDoPrototipo } from "@/features/prototipo/components/RelatorioDoPrototipo"
import { hojeMais } from "@/features/prototipo/dados-iniciais"
import { SECOES } from "@/features/documentos/secoes"
import { entrarComo, enviar, recomecar, registrarParecer, responder, usePrototipo } from "@/features/prototipo/store"
import type { TipoDocumento } from "@/features/prototipo/tipos"
import { usePlanStore } from "@/stores/usePlanStore"

// Antes dos imports: modoDemo liga o cliente local de planos.
const { push, replace, params } = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_MODO_DEMO = "1"
  return { push: vi.fn(), replace: vi.fn(), params: { id: "" } }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }), useParams: () => params, usePathname: () => "/planos/x/capa/" }))
vi.mock("recharts", async (importar) => ({
  ...(await importar<typeof import("recharts")>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width?: number; height?: number }> }) =>
    cloneElement(children, { width: 600, height: 300 }),
}))

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  recomecar()
})

const abrir = (tela: ReactNode, papel: "startup" | "mentor" = "startup") =>
  render(
    <ComQuery>
      <GuardaPrototipo papel={papel}>{tela}</GuardaPrototipo>
    </ComQuery>,
  )

const documento = (tipo: TipoDocumento, id: "marina" | "caio" = "marina") => usePrototipo.getState().startups[id].documentos[tipo]
const botao = (nome: string) => screen.getByRole("button", { name: nome })

async function enviarRequisitos() {
  entrarComo("marina")
  const tela = abrir(<EnvioDoPrototipo tipo="requisitos" />)
  await userEvent.click(botao("Enviar ao mentor"))
  expect(await screen.findByText(/Documento enviado!/)).toBeInTheDocument()
  tela.unmount()
}

async function avaliar(resultado: "Aceito" | "Ajustes solicitados", orientacao: string, prazo?: string) {
  entrarComo("helena")
  const tela = abrir(<AvaliarDoPrototipo startup="marina" tipo="requisitos" />, "mentor")
  await userEvent.click(screen.getByRole("radio", { name: resultado }))
  await userEvent.type(screen.getByRole("textbox", { name: "Orientação para a startup" }), orientacao)
  if (prazo) await userEvent.type(screen.getByLabelText("Prazo para os ajustes"), prazo)
  await userEvent.click(botao("Enviar parecer"))
  await vi.waitFor(() => expect(push).toHaveBeenLastCalledWith("/mentor"))
  tela.unmount()
}

describe("percurso completo", () => {
  it("Marina preenche e envia, Helena pede ajustes, Marina reenvia e Helena aceita", async () => {
    entrarComo("marina")
    const preenchimento = abrir(<PreenchimentoDoPrototipo tipo="requisitos" />)
    for (const { titulo } of SECOES.requisitos) await userEvent.type(screen.getByRole("textbox", { name: titulo }), `Texto de ${titulo}`)
    expect(screen.getByRole("link", { name: "Enviar ao mentor" })).toHaveAttribute("href", "/documentos/requisitos/enviar")
    preenchimento.unmount()

    await enviarRequisitos()
    expect(documento("requisitos").situacao).toBe("em-avaliacao")

    await avaliar("Ajustes solicitados", "Detalhe a bateria.", hojeMais(5))
    entrarComo("helena")
    const lista = abrir(<AvaliacoesDoPrototipo />, "mentor")
    expect(screen.getByRole("status")).toHaveTextContent("Parecer enviado")
    lista.unmount()

    entrarComo("marina")
    const parecer = abrir(<ParecerDoPrototipo tipo="requisitos" />)
    expect(screen.getByText("Detalhe a bateria.")).toBeInTheDocument()
    expect(screen.getByText(/Faça os ajustes até/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Fazer ajustes" })).toHaveAttribute("href", "/documentos/requisitos")
    parecer.unmount()

    await enviarRequisitos()
    await avaliar("Aceito", "Pode seguir.")

    entrarComo("marina")
    abrir(<ParecerDoPrototipo tipo="requisitos" />)
    expect(screen.getByText(/Seu Documento de Requisitos foi aceito/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Voltar à jornada" })).toHaveAttribute("href", "/jornada")
    const anteriores = screen.getByRole("region", { name: "Pareceres anteriores" })
    expect(within(anteriores).getByText("Detalhe a bateria.")).toBeInTheDocument()
  })
})

describe("preenchimento e envio", () => {
  it("lista o que falta, com um link por item, sem o botão de envio", () => {
    entrarComo("marina")
    responder("marina", "requisitos", "objetivos", "Irrigar")
    const tela = abrir(<EnvioDoPrototipo tipo="requisitos" />)
    expect(screen.getByRole("link", { name: "Requisitos" })).toHaveAttribute("href", "/documentos/requisitos#requisitos")
    expect(screen.queryByRole("link", { name: "Objetivos" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Enviar ao mentor" })).not.toBeInTheDocument()
    tela.unmount()
    abrir(<EnvioDoPrototipo tipo="plano" />)
    expect(screen.getByRole("link", { name: "Sumário: Resumo do negócio" })).toHaveAttribute("href", "/planos/prototipo-marina/sumario")
    expect(screen.queryByRole("button", { name: "Enviar ao mentor" })).not.toBeInTheDocument()
  })

  it("a sugestão só altera o texto depois de Aplicar", async () => {
    entrarComo("marina")
    abrir(<PreenchimentoDoPrototipo tipo="requisitos" />)
    await userEvent.click(botao("Sugerir com IA: Objetivos"))
    expect(screen.getByText("Exemplo de sugestão da IA")).toBeInTheDocument()
    await userEvent.click(botao("Descartar"))
    expect(screen.getByRole("textbox", { name: "Objetivos" })).toHaveValue("")
    expect(documento("requisitos").situacao).toBe("nao-iniciado")
    await userEvent.click(botao("Sugerir com IA: Objetivos"))
    await userEvent.click(botao("Aplicar"))
    expect(screen.getByRole("textbox", { name: "Objetivos" })).toHaveValue(SECOES.requisitos[0].exemploIa)
    expect(screen.getAllByText("Ivo Criativo")).toHaveLength(1)
  })

  it("em avaliação, o documento fica só para leitura", () => {
    entrarComo("caio")
    abrir(<PreenchimentoDoPrototipo tipo="requisitos" />)
    expect(screen.getByRole("textbox", { name: "Objetivos" })).toHaveAttribute("readonly")
    expect(screen.getByText("Este documento está em avaliação. A edição volta quando o parecer chegar.")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Enviar ao mentor" })).not.toBeInTheDocument()
  })
})

describe("PDF dos documentos de texto", () => {
  it("traz o que está neste navegador, com o nome da startup", () => {
    entrarComo("caio")
    abrir(<RelatorioDoPrototipo tipo="requisitos" />)
    expect(screen.getByRole("heading", { level: 1, name: "Maré Clara" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 2, name: "1. Objetivos" })).toBeInTheDocument()
    expect(screen.queryByText("Não preenchido")).not.toBeInTheDocument()
  })

  it("sem documento, leva ao preenchimento", () => {
    entrarComo("marina")
    abrir(<RelatorioDoPrototipo tipo="requisitos" />)
    expect(replace).toHaveBeenLastCalledWith("/documentos/requisitos")
  })
})

describe("foco e situação", () => {
  it("depois do envio, o foco vai para o novo título", async () => {
    entrarComo("marina")
    for (const { campo } of SECOES.requisitos) responder("marina", "requisitos", campo, "Texto")
    abrir(<EnvioDoPrototipo tipo="requisitos" />)
    expect(screen.getByRole("heading", { name: "Enviar para avaliação?" })).toHaveFocus()
    await userEvent.click(botao("Enviar ao mentor"))
    expect(await screen.findByRole("heading", { name: "Documento em avaliação" })).toHaveFocus()
  })

  it("editar um documento com ajustes mantém a situação e o prazo até o reenvio", () => {
    entrarComo("caio")
    registrarParecer("caio", "requisitos", { resultado: "ajustes", orientacao: "Rever", prazo: hojeMais(5) })
    responder("caio", "requisitos", "objetivos", "Novo texto")
    expect(documento("requisitos", "caio")).toMatchObject({ situacao: "ajustes", respostas: { objetivos: "Novo texto" } })
  })
})

describe("parecer da mentora", () => {
  it("exige resultado, orientação e prazo que não seja anterior a hoje", async () => {
    entrarComo("helena")
    abrir(<AvaliarDoPrototipo startup="caio" tipo="requisitos" />, "mentor")
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked()
    await userEvent.click(botao("Enviar parecer"))
    expect(screen.getByText("Escolha o resultado.")).toBeInTheDocument()
    expect(screen.getByText("Escreva a orientação para a startup.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Ajustes solicitados" }))
    await userEvent.click(botao("Enviar parecer"))
    expect(screen.getByText("Informe o prazo dos ajustes.")).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText("Prazo para os ajustes"), hojeMais(-2))
    await userEvent.click(botao("Enviar parecer"))
    expect(screen.getByText("Escolha uma data a partir de hoje.")).toBeInTheDocument()
    expect(documento("requisitos", "caio").situacao).toBe("em-avaliacao")
  })

  it("lista os enviados, os que aguardam primeiro, e não mostra o que não foi enviado", () => {
    entrarComo("helena")
    const lista = abrir(<AvaliacoesDoPrototipo />, "mentor")
    expect(screen.getAllByRole("link", { name: /Maré Clara/ }).map((l) => l.getAttribute("aria-label"))).toEqual([
      "Avaliar: Documento de Requisitos, Maré Clara",
      "Ver parecer: Plano de Negócios, Maré Clara",
    ])
    lista.unmount()
    abrir(<AvaliarDoPrototipo startup="caio" tipo="levantamento" />, "mentor")
    expect(screen.getByText("Este documento ainda não foi enviado para avaliação.")).toBeInTheDocument()
    expect(screen.queryByText(/oxigênio/)).not.toBeInTheDocument()
  })

  it("Helena corrige os ajustes e reabre um documento aceito", async () => {
    entrarComo("helena")
    const correcao = abrir(<AvaliarDoPrototipo startup="caio" tipo="plano" />, "mentor")
    expect(screen.queryByRole("button", { name: "Imprimir ou salvar PDF" })).not.toBeInTheDocument()
    await userEvent.click(botao("Corrigir parecer"))
    await userEvent.type(screen.getByRole("textbox", { name: "Orientação para a startup" }), " Só a assinatura.")
    await userEvent.click(botao("Enviar correção"))
    await vi.waitFor(() => expect(documento("plano", "caio").pareceres).toHaveLength(2))
    expect(documento("plano", "caio").situacao).toBe("ajustes")
    correcao.unmount()

    registrarParecer("caio", "requisitos", { resultado: "aceito", orientacao: "Pode seguir.", prazo: null })
    abrir(<AvaliarDoPrototipo startup="caio" tipo="requisitos" />, "mentor")
    await userEvent.click(botao("Reabrir documento"))
    await userEvent.type(screen.getByRole("textbox", { name: "Orientação para a startup" }), "Rever a bateria.")
    await userEvent.type(screen.getByLabelText("Prazo para os ajustes"), hojeMais(5))
    await userEvent.click(botao("Enviar parecer"))
    await vi.waitFor(() => expect(documento("requisitos", "caio").situacao).toBe("ajustes"))
    expect(documento("requisitos", "caio").pareceres.map((p) => p.orientacao)).toEqual(["Pode seguir.", "Rever a bateria."])
  })

  it("lê o plano sem torná-lo o plano editável", () => {
    enviar("caio", "plano")
    entrarComo("helena")
    abrir(<AvaliarDoPrototipo startup="caio" tipo="plano" />, "mentor")
    expect(screen.getByRole("button", { name: "Imprimir ou salvar PDF" })).toBeEnabled()
    expect(usePlanStore.getState().plano).toBeNull()
  })
})

describe("plano travado", () => {
  const capa = () => lerPlanoLocal(localStorage, "prototipo-caio")!.capa
  const abrirPlano = (id: string, tela: ReactNode = <FormularioCapa />) => {
    params.id = id
    return abrir(
      <PlanoLayout>
        {tela}
      </PlanoLayout>,
    )
  }

  it.each(["em-avaliacao", "aceito"])("em %s, nem a store nem a gravação aceitam edição", async (situacao) => {
    entrarComo("caio")
    usePlanStore.getState().hidratar(lerPlanoLocal(localStorage, "prototipo-caio")!)
    enviar("caio", "plano")
    if (situacao === "aceito") registrarParecer("caio", "plano", { resultado: "aceito", orientacao: "Ok", prazo: null })
    const antes = capa()
    const mudada = { ...antes, empresa: "Outra" }
    act(() => usePlanStore.getState().atualizarSecao("capa", mudada))
    expect(usePlanStore.getState().dirty.size).toBe(0)
    expect(usePlanStore.getState().plano!.capa).toEqual(antes)
    await expect(clientePlanos.salvarSecao("prototipo-caio", "capa", mudada)).rejects.toThrow()
    expect(capa()).toEqual(antes)
  })

  it("mostra o aviso e deixa os campos só para leitura", async () => {
    enviar("caio", "plano")
    entrarComo("caio")
    abrirPlano("prototipo-caio")
    expect(await screen.findByRole("textbox", { name: /empresa/i })).toHaveAttribute("readonly")
    expect(screen.getByText("Este documento está em avaliação. A edição volta quando o parecer chegar.")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Enviar ao mentor" })).not.toBeInTheDocument()
  })

  it("travado, as abas e a ajuda continuam disponíveis para leitura", async () => {
    enviar("caio", "plano")
    entrarComo("caio")
    abrirPlano("prototipo-caio", <FormularioSazonalidade />)
    fireEvent.click(await screen.findByRole("tab", { name: "Ano 2" }))
    expect(screen.getByRole("tab", { name: "Ano 2" })).toHaveAttribute("aria-selected", "true")
    for (const campo of screen.getAllByRole("textbox")) expect(campo).toHaveAttribute("readonly")
    const ajuda = screen.getByRole("button", { name: "Como preencher: Projeção por ano" })
    fireEvent.click(ajuda)
    expect(await screen.findByRole("dialog")).toBeInTheDocument()
  })

  it("editar o plano muda para Em preenchimento", async () => {
    entrarComo("marina")
    abrirPlano("prototipo-marina")
    await userEvent.type(await screen.findByRole("textbox", { name: /empresa/i }), "Horta")
    await userEvent.tab()
    expect(documento("plano").situacao).toBe("em-preenchimento")
    expect(screen.getByRole("link", { name: "Enviar ao mentor" })).toHaveAttribute("href", "/documentos/plano/enviar")
  })

  it.each(["prototipo-caio", "demo-1"])("não abre o plano %s, que não é da startup atual", (id) => {
    entrarComo("marina")
    abrirPlano(id)
    expect(replace).toHaveBeenLastCalledWith("/planos")
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })
})
