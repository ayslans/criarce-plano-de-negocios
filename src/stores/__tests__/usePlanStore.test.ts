import { beforeEach, describe, expect, it } from "vitest"
import { planoPadrao } from "@/features/plano/schema"
import { situacaoNaTela, usePlanStore } from "@/stores/usePlanStore"

const V = (n: number) => `00000000-0000-4000-8000-000000000001.${n}`
const estado = () => usePlanStore.getState()
const plano = (id = "p1") => ({ ...planoPadrao("Teste"), id, versao: V(1) })
const editar = (empresa: string) => estado().atualizarSecao("capa", { ...estado().plano!.capa, empresa })

beforeEach(() => {
  usePlanStore.setState(usePlanStore.getInitialState())
  estado().hidratar(plano())
})

describe("bases e conflitos por seção", () => {
  it("abrir define a base de todas as seções; gravar uma muda só a dela", () => {
    expect(new Set(Object.values(estado().bases))).toEqual(new Set([V(1)]))
    editar("A")
    estado().marcarSalvo("p1", "capa", { dados: estado().plano!.capa, base: V(1), versao: V(4) })
    expect(estado().bases).toMatchObject({ capa: V(4), avaliacoes: V(1), financeiro: V(1) })
  })

  it("reler o mesmo plano mantém a hora do último salvamento; abrir outro, não", () => {
    editar("A")
    estado().marcarSalvo("p1", "capa", { dados: estado().plano!.capa, base: V(1), versao: V(4) })
    const { salvoEm } = estado()
    estado().hidratar(plano())
    expect(salvoEm).toBeInstanceOf(Date)
    expect(estado().salvoEm).toBe(salvoEm)
    estado().hidratar(plano("p2"))
    expect(estado().salvoEm).toBeUndefined()
  })

  it("a falha de uma seção não some quando outra é salva", () => {
    editar("A")
    estado().atualizarSecao("parecer", { ...estado().plano!.parecer })
    estado().marcarErro("p1")
    estado().marcarSalvo("p1", "parecer", { dados: estado().plano!.parecer, base: V(1), versao: V(2) })
    expect(estado().estadoSalvamento).toBe("erro")
    estado().marcarSalvo("p1", "capa", { dados: estado().plano!.capa, base: V(1), versao: V(3) })
    expect(estado().estadoSalvamento).toBe("salvo")
    // Sem nada por salvar, uma falha atrasada não diz nada.
    estado().marcarErro("p1")
    expect(estado().estadoSalvamento).toBe("salvo")
  })

  it("sem versão, como no protótipo, não há base", () => {
    estado().hidratar({ ...planoPadrao("Teste"), id: "demo-1" })
    expect(estado().bases).toEqual({})
  })

  it("recusa de um envio com base que já mudou é ignorada", () => {
    editar("A")
    estado().marcarSalvo("p1", "capa", { dados: estado().plano!.capa, base: V(1), versao: V(4) })
    estado().marcarConflito("p1", "capa", "secao_alterada", V(1))
    expect(estado().conflitos).toEqual({})
  })

  it("recusa que chega depois da troca de plano fica no plano dela", () => {
    editar("Meu texto")
    estado().hidratar(plano("p2"))
    estado().marcarConflito("p1", "capa", "secao_alterada", V(1))
    expect(estado().conflitos).toEqual({})
    estado().hidratar(plano("p1"))
    expect(estado().conflitos.capa).toEqual({ motivo: "secao_alterada" })
    expect(estado().plano?.capa.empresa).toBe("Meu texto")
  })

  it("abandonar esquece o texto por salvar deste plano, e a reabertura vem do servidor", () => {
    editar("Meu texto")
    estado().marcarConflito("p1", "capa", "fora_da_equipe", V(1))
    expect(situacaoNaTela(estado())).toBe("erro")
    estado().abandonar()
    estado().hidratar(plano())
    expect(estado()).toMatchObject({ conflitos: {}, estadoSalvamento: "salvo" })
    expect(estado().plano?.capa.empresa).toBe("")
  })
})
