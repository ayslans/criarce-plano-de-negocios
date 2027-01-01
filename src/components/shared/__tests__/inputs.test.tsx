import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Money } from "@phosphor-icons/react"
import { describe, expect, it, vi } from "vitest"
import { CurrencyInput } from "../CurrencyInput"
import { MetricCard } from "../MetricCard"
import { PercentInput } from "../PercentInput"

const normalizar = (s: string) => s.replace(/[\u00a0\u202f]/g, " ")

const Controlado = ({ inicial, onChange, Campo }: { inicial: number; onChange: (v: number) => void; Campo: typeof CurrencyInput }) => {
  const [valor, setValor] = useState(inicial)
  return <Campo aria-label="campo" value={valor} onChange={(v) => { setValor(v); onChange(v) }} />
}

describe("CurrencyInput", () => {
  it("digita em formato BR, sai do campo e formata", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Controlado Campo={CurrencyInput} inicial={0} onChange={onChange} />)
    const campo = screen.getByLabelText("campo") as HTMLInputElement
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, "1.234,56")
    await user.tab()
    expect(onChange).toHaveBeenLastCalledWith(1234.56)
    expect(normalizar(campo.value)).toBe("R$ 1.234,56")
  })

  it("rejeita texto inválido mantendo o valor anterior", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Controlado Campo={CurrencyInput} inicial={50} onChange={onChange} />)
    const campo = screen.getByLabelText("campo") as HTMLInputElement
    await user.click(campo)
    await user.clear(campo)
    await user.paste("abc")
    expect(campo).toHaveAttribute("aria-invalid", "true")
    await user.tab()
    expect(onChange).not.toHaveBeenCalled()
    expect(normalizar(campo.value)).toBe("R$ 50,00")
    expect(campo).toHaveAttribute("aria-invalid", "true")
  })

  it("limpa aria-invalid ao focar de novo", async () => {
    const user = userEvent.setup()
    render(<Controlado Campo={CurrencyInput} inicial={50} onChange={vi.fn()} />)
    const campo = screen.getByLabelText("campo")
    await user.click(campo)
    await user.clear(campo)
    await user.paste("abc")
    await user.tab()
    expect(campo).toHaveAttribute("aria-invalid", "true")
    await user.click(campo)
    expect(campo).not.toHaveAttribute("aria-invalid", "true")
  })

  it("não acusa erro enquanto só o sinal foi digitado", async () => {
    const user = userEvent.setup()
    render(<Controlado Campo={CurrencyInput} inicial={0} onChange={vi.fn()} />)
    const campo = screen.getByLabelText("campo")
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, "-")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("aceita negativo", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Controlado Campo={CurrencyInput} inicial={0} onChange={onChange} />)
    const campo = screen.getByLabelText("campo")
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, "-300")
    await user.tab()
    expect(onChange).toHaveBeenLastCalledWith(-300)
  })
})

describe("PercentInput", () => {
  it("converte 12,5 em fração 0.125", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Controlado Campo={PercentInput} inicial={0} onChange={onChange} />)
    const campo = screen.getByLabelText("campo") as HTMLInputElement
    await user.click(campo)
    await user.clear(campo)
    await user.type(campo, "12,5")
    await user.tab()
    expect(onChange).toHaveBeenLastCalledWith(0.125)
    expect(normalizar(campo.value)).toBe("12,50%")
  })
})

describe("MetricCard", () => {
  it("mostra título, valor e variação", () => {
    render(<MetricCard titulo="Faturamento" valor="R$ 10,00" icone={Money} variacao={0.1} tom="positivo" />)
    expect(screen.getByText("Faturamento")).toBeInTheDocument()
    expect(screen.getByText("R$ 10,00")).toBeInTheDocument()
    expect(normalizar(screen.getByText(/10,00%/).textContent ?? "")).toBe("+10,00%")
  })

  it("variação null mostra n/d", () => {
    render(<MetricCard titulo="X" valor="1" icone={Money} variacao={null} />)
    expect(screen.getByText("n/d")).toBeInTheDocument()
  })
})

