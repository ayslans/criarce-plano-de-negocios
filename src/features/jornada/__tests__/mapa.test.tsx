import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import MapaPage from "@/app/jornada/page"
import { atender, fetchMock, jornada, resposta, servidor } from "@/features/jornada/__tests__/api-falsa"
import { JornadaDaConta } from "@/features/jornada/components/JornadaDaConta"
import { FASES } from "@/features/jornada/fases"
import { comToken, responderToken } from "@/lib/__tests__/com-token"

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }))

beforeEach(() => {
  vi.stubGlobal("fetch", comToken(fetchMock))
  responderToken(200)
  fetchMock.mockReset().mockImplementation(atender)
  replace.mockReset()
  Object.assign(servidor, { jornada: { ...jornada, trilha: "ideacao" }, nomeSugerido: null, equipe: null })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

// As repetições continuam, só que sem espera.
const abrir = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <JornadaDaConta>
        <MapaPage />
      </JornadaDaConta>
    </QueryClientProvider>,
  )
const abrirMapa = async () => {
  abrir()
  return within(await screen.findByRole("list")).getAllByRole("listitem")
}

it("mostra as 11 fases na ordem", async () => {
  const fases = await abrirMapa()
  expect(fases).toHaveLength(11)
  expect(fases.map((fase) => within(fase).getByRole("heading").textContent)).toEqual(FASES.map(({ titulo }) => titulo))
})

it("as fases 2, 3, 4, 10 e 11 levam aos planos da conta", async () => {
  const fases = await abrirMapa()
  const destinos = fases.flatMap((fase, i) => within(fase).queryAllByRole("link").map((link) => [i + 1, link.getAttribute("href")]))
  expect(destinos).toEqual([2, 3, 4, 10, 11].map((numero) => [numero, "/planos"]))
})

it("cumprimenta pelo nome, mostra a startup e a trilha, e permite editar as duas escolhas", async () => {
  await abrirMapa()
  expect(screen.getByText("Ivo Criativo").nextElementSibling).toHaveTextContent("Olá, Marina! Estas são as 11 fases até o DemoDay.")
  expect(screen.getByText(/Horta Viva, na trilha Ideação e Desenvolvimento\./)).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Editar perfil" })).toHaveAttribute("href", "/jornada/boas-vindas")
  expect(screen.getByRole("link", { name: "Trocar trilha" })).toHaveAttribute("href", "/jornada/trilha")
  expect(screen.getByRole("link", { name: "Equipe" })).toHaveAttribute("href", "/equipe")
  expect(replace).not.toHaveBeenCalled()
})

it("nenhuma fase aparece como atual, concluída ou bloqueada", async () => {
  for (const fase of await abrirMapa()) {
    expect(fase.closest("[aria-current]") ?? fase.querySelector("[aria-current]")).toBeNull()
    expect(fase).not.toHaveTextContent(/conclu[ií]d|atual|bloquead/i)
  }
})

it.each([
  ["sem perfil", null, "/jornada/boas-vindas"],
  ["sem trilha", jornada, "/jornada/trilha"],
])("%s, leva à etapa que falta sem mostrar o mapa", async (_caso, gravada, destino) => {
  servidor.jornada = gravada
  abrir()
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(destino))
  expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  expect(screen.queryByRole("list")).not.toBeInTheDocument()
})

it("com o servidor fora do ar, mostra o erro e não redireciona", async () => {
  fetchMock.mockImplementation(async () => resposta(503))
  abrir()
  expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar sua jornada.")
  expect(screen.getByRole("button", { name: "Tentar novamente" })).toBeInTheDocument()
  expect(replace).not.toHaveBeenCalled()
})
