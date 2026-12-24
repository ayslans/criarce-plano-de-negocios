import { get } from "react-hook-form"
import { expect, it } from "vitest"
import { BLOCOS } from "@/features/assistente/blocos"
import { planoPadrao } from "@/features/plano/schema"

const PROIBIDOS =
  /dadosEmpresarios|formaJuridica|fontesRecursos|contratoLocacao|remuneracao|funcoes|precosPraticados|gastoMedio|situacaoFinanceira|sazonalidadeGastoMedio|^preco\.|posicao$|cicloVida/

const blocos = Object.values(BLOCOS)

it("atende as 16 seções e nenhum campo proibido", () => {
  expect(blocos).toHaveLength(16)
  expect(blocos.flatMap((b) => b.campos.map((c) => c.id)).filter((id) => PROIBIDOS.test(id))).toEqual([])
})

// Um campo novo na tela só chega à IA depois de alguém rever estes números.
it("atende só a quantidade prevista de campos em cada seção", () => {
  expect(Object.fromEntries(Object.entries(BLOCOS).map(([id, b]) => [id, b.campos.length]))).toEqual({
    sumario: 2, forcas: 1, fraquezas: 1, oportunidades: 1, ameacas: 1,
    produto: 8, promocao: 7, comunicacao: 9, distribuicao: 6, forcaVendas: 4,
    processo: 3, layout: 7,
    necessidades: 2, segmentacao: 5, consumidoresPf: 13, consumidoresPj: 8,
  })
})

it("todo campo existe no formato da seção e tem orientação", () => {
  const plano = planoPadrao("Teste")
  for (const { secao, finalidade, campos } of blocos) {
    expect(finalidade).not.toBe("")
    for (const { id, lista, orientacao } of campos) {
      expect(get(plano[secao], id), id).toEqual(lista ? [] : "")
      expect(orientacao, id).not.toBe("")
    }
  }
})

// A IA copiava o exemplo da ajuda como se fosse um fato do negócio.
it("a orientação não leva o exemplo da ajuda", () => {
  expect(BLOCOS.promocao.campos[1].orientacao).toBe("Diga o desconto, o período e o motivo.")
  expect(blocos.flatMap((b) => b.campos).filter((c) => c.orientacao.includes("Exemplo"))).toEqual([])
})
