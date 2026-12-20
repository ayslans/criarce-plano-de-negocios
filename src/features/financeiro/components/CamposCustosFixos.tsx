"use client"

import { CampoValor } from "@/components/shared/CampoValor"
import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { TabelaTotais } from "@/components/shared/TabelaTotais"
import { ORIENTACOES_FINANCEIRO } from "@/features/financeiro/orientacoes"
import { usePlanStore } from "@/stores/usePlanStore"

const CAMPOS_FIXOS = [
  ["agua", "Água"],
  ["luz", "Luz"],
  ["telefone", "Telefone e internet"],
  ["contador", "Contador"],
  ["despesasVeiculos", "Despesas com veículos"],
  ["materialExpediente", "Material de expediente e consumo"],
  ["aluguel", "Aluguel"],
  ["seguros", "Seguros"],
  ["propaganda", "Propaganda e publicidade"],
  ["manutencao", "Manutenção"],
  ["condominio", "Condomínio"],
  ["viagem", "Despesas de viagem"],
  ["servicosTerceiros", "Serviços de terceiros"],
  ["onibusTaxisSelos", "Ônibus, táxis e selos"],
] as const

/** Custos fixos mensais informados; mão de obra, pró-labore e depreciação entram no total pelo motor. */
export function CamposCustosFixos() {
  const total = usePlanStore((s) => s.resultado?.custosFixos.total)
  return (
    <CartaoSecao
      titulo="Custos fixos mensais"
      orientacao={ORIENTACOES_FINANCEIRO.custosFixos}
      descricao="Gastos que existem todo mês, independentemente das vendas. Mão de obra, pró-labore e depreciação são somados automaticamente."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {CAMPOS_FIXOS.map(([campo, rotulo]) => (
          <CampoValor key={campo} nome={`custosFixos.${campo}`} rotulo={rotulo} tipo="moeda" />
        ))}
      </div>
      <TabelaTotais rotulo="Totais dos custos fixos" linhas={[{ rotulo: "Total de custos fixos", valor: total ?? 0 }]} />
    </CartaoSecao>
  )
}
