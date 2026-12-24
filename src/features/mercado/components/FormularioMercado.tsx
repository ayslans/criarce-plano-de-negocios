"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { AssistenteSecao } from "@/features/assistente/components/AssistenteSecao"
import { ORIENTACOES_MERCADO } from "@/features/mercado/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"
import {
  CAMPOS_CONSUMIDORES_PF,
  CAMPOS_CONSUMIDORES_PJ,
  CAMPOS_NECESSIDADES,
  CAMPOS_SEGMENTACAO,
} from "@/features/mercado/campos-mercado"
import { SecaoConcorrentes } from "@/features/mercado/components/SecaoConcorrentes"
import { SecaoFornecedores } from "@/features/mercado/components/SecaoFornecedores"

export function FormularioMercado() {
  const tela = useFormularioSecao({ secao: "mercado" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Análise de mercado"
      introducao="Entenda quem são os seus clientes, de quem você compra e contra quem compete. Preencha o que souber agora e complete depois."
      blocoAvaliacao="mercado"
    >
      <CartaoSecao titulo="Necessidades que o produto atende" orientacao={ORIENTACOES_MERCADO.necessidades} acao={<AssistenteSecao bloco="necessidades" />}>
        <GrupoCampos campos={CAMPOS_NECESSIDADES} prefixo="necessidades" />
      </CartaoSecao>
      <CartaoSecao titulo="Segmentação de mercado" orientacao={ORIENTACOES_MERCADO.segmentacao} acao={<AssistenteSecao bloco="segmentacao" />} descricao="Divida o mercado em grupos de clientes com características parecidas.">
        <GrupoCampos campos={CAMPOS_SEGMENTACAO} prefixo="segmentacao" />
      </CartaoSecao>
      <CartaoSecao titulo="Consumidores pessoa física" orientacao={ORIENTACOES_MERCADO.consumidoresPf} acao={<AssistenteSecao bloco="consumidoresPf" />} descricao="Perfil do cliente que compra para si.">
        <GrupoCampos campos={CAMPOS_CONSUMIDORES_PF} prefixo="consumidores.pf" />
      </CartaoSecao>
      <CartaoSecao titulo="Consumidores pessoa jurídica" orientacao={ORIENTACOES_MERCADO.consumidoresPj} acao={<AssistenteSecao bloco="consumidoresPj" />} descricao="Perfil do cliente que compra em nome de uma empresa.">
        <GrupoCampos campos={CAMPOS_CONSUMIDORES_PJ} prefixo="consumidores.pj" />
      </CartaoSecao>
      <SecaoFornecedores />
      <SecaoConcorrentes />
    </TelaFormulario>
  )
}
