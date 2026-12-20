import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import DashboardLayout from "@/app/(dashboard)/layout"
import type { Orientacao } from "@/components/shared/BotaoOrientacao"
import { FormularioCapa } from "@/features/estrategico/components/FormularioCapa"
import { FormularioFofa } from "@/features/estrategico/components/FormularioFofa"
import { FormularioMarketing } from "@/features/estrategico/components/FormularioMarketing"
import { FormularioOperacional } from "@/features/estrategico/components/FormularioOperacional"
import { FormularioParecer } from "@/features/estrategico/components/FormularioParecer"
import { FormularioSumario } from "@/features/estrategico/components/FormularioSumario"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { FormularioMercado } from "@/features/mercado/components/FormularioMercado"
import { ORIENTACOES_MERCADO } from "@/features/mercado/orientacoes"
import { planoPadrao } from "@/features/plano/schema"
import { usePlanStore } from "@/stores/usePlanStore"
import { verificarOrientacoes } from "./verificar-orientacoes"

const caminho = vi.hoisted(() => ({ atual: "/planos/p1/capa" }))
vi.mock("next/navigation", () => ({
  usePathname: () => caminho.atual,
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }))

const emTela = (tela: ReactNode, rota: string) => {
  caminho.atual = rota
  return render(<DashboardLayout>{tela}</DashboardLayout>)
}

beforeEach(() => {
  usePlanStore.setState(usePlanStore.getInitialState())
  usePlanStore.getState().hidratar({ ...planoPadrao("Teste"), id: "p1" })
})

const telas: [string, () => ReactNode, string][] = [
  ["Capa", FormularioCapa, "capa"],
  ["Sumário", FormularioSumario, "sumario"],
  ["FOFA", FormularioFofa, "fofa"],
  ["Marketing", FormularioMarketing, "marketing"],
  ["Operacional", FormularioOperacional, "operacional"],
  ["Parecer", FormularioParecer, "parecer"],
  ["Mercado", FormularioMercado, "mercado"],
]

describe("orientações das telas estratégicas e de mercado", () => {
  it.each(telas)("%s: cada campo tem orientação e cada orientação existe na tela", async (_nome, Tela, rota) => {
    emTela(<Tela />, `/planos/p1/${rota}`)
    for (const botao of screen.queryAllByRole("button", { name: /^Adicionar/ })) await userEvent.click(botao)
    await verificarOrientacoes()
  }, 60000)

  it("abrir o (i) preserva o que foi digitado", async () => {
    emTela(<FormularioCapa />, "/planos/p1/capa")
    await userEvent.type(screen.getByRole("textbox", { name: "Nome da empresa" }), "AgroSensor")
    await userEvent.click(screen.getByRole("button", { name: "Como preencher: Identificação do plano" }))
    await userEvent.keyboard("{Escape}")
    expect(screen.getByRole("textbox", { name: "Nome da empresa" })).toHaveValue("AgroSensor")
    expect(usePlanStore.getState().plano?.capa.empresa).toBe("AgroSensor")
  })

  it("os textos seguem o padrão", () => {
    expect(Object.keys(ORIENTACOES_ESTRATEGICO)).toHaveLength(15)
    expect(Object.keys(ORIENTACOES_MERCADO)).toHaveLength(6)
    const todas: Orientacao[] = [...Object.values(ORIENTACOES_ESTRATEGICO), ...Object.values(ORIENTACOES_MERCADO)]
    const textos = todas.flatMap((o) => [o.finalidade, ...o.itens.flatMap((i) => [i.campo, i.como, i.exemplo ?? ""])])
    for (const t of textos) expect(t).not.toMatch(/[—–]/)
    for (const o of todas) {
      expect(o.finalidade.trim()).not.toBe("")
      for (const i of o.itens) {
        expect(i.como.trim()).not.toBe("")
        if (i.exemplo !== undefined) expect(i.exemplo.trim()).not.toBe("")
      }
    }
    const finalidades = todas.map((o) => o.finalidade)
    expect(new Set(finalidades).size).toBe(finalidades.length)
  })
})
