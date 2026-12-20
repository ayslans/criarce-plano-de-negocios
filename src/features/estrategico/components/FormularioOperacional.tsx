"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import type { CampoDef } from "@/components/shared/CampoFormulario"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

const PROCESSO: readonly CampoDef[] = [
  { nome: "capacidadeMaxima", rotulo: "Capacidade máxima de produção ou atendimento", ajuda: "Quanto o negócio consegue entregar por dia ou por mês com a estrutura planejada.", tipo: "area" },
  { nome: "volumeInicial", rotulo: "Volume inicial esperado", ajuda: "Quanto você pretende entregar nos primeiros meses, em relação à capacidade máxima.", tipo: "area" },
  { nome: "estoquesIniciais", rotulo: "Estoques iniciais", ajuda: "Quais materiais e produtos precisam estar disponíveis na abertura e em que quantidade.", tipo: "area" },
  { nome: "funcoes", rotulo: "Funções e responsabilidades", ajuda: "Quem faz o quê no dia a dia: atendimento, produção, compras, finanças e entrega.", tipo: "area" },
]

const LAYOUT: readonly CampoDef[] = [
  { nome: "fluxos", rotulo: "Fluxos de pessoas, materiais e produtos", ajuda: "Descreva o caminho percorrido, da entrada de insumos até a entrega ao cliente.", tipo: "area" },
  { nome: "espacoUtil", rotulo: "Espaço útil", ajuda: "Área disponível e como ela será aproveitada.", tipo: "area" },
  { nome: "disposicaoPostos", rotulo: "Disposição dos postos de trabalho", ajuda: "Onde cada atividade acontece e como os postos se relacionam.", tipo: "area" },
  { nome: "movimentacao", rotulo: "Movimentação de pessoas e materiais", ajuda: "Como equipe, clientes e mercadorias circulam sem atrapalhar uns aos outros.", tipo: "area" },
  { nome: "ambiente", rotulo: "Ambiente", ajuda: "Iluminação, ventilação, ruído e demais condições do local.", tipo: "area" },
  { nome: "conforto", rotulo: "Conforto e acessibilidade", ajuda: "O que torna o espaço agradável e acessível para equipe e clientes.", tipo: "area" },
  { nome: "areasRestritas", rotulo: "Áreas restritas", ajuda: "Espaços de acesso limitado, como estoque, caixa ou áreas técnicas.", tipo: "area" },
]

export function FormularioOperacional() {
  const tela = useFormularioSecao({ secao: "operacional" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Plano operacional"
      introducao="Como o negócio funcionará na prática: capacidade, rotina da equipe e organização do espaço."
      blocoAvaliacao="operacional"
    >
      <CartaoSecao titulo="Processo operacional" orientacao={ORIENTACOES_ESTRATEGICO.processo}>
        <GrupoCampos campos={PROCESSO} />
      </CartaoSecao>
      <CartaoSecao titulo="Layout" orientacao={ORIENTACOES_ESTRATEGICO.layout} descricao="Organização física do espaço de trabalho e de atendimento.">
        <GrupoCampos campos={LAYOUT} prefixo="layout" />
      </CartaoSecao>
    </TelaFormulario>
  )
}
