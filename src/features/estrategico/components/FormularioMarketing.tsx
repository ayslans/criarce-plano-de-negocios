"use client"

import { CartaoSecao } from "@/components/shared/CartaoSecao"
import { GrupoCampos } from "@/components/shared/GrupoCampos"
import { TelaFormulario } from "@/components/shared/TelaFormulario"
import { AssistenteSecao } from "@/features/assistente/components/AssistenteSecao"
import { CanaisDistribuicao } from "@/features/estrategico/components/CanaisDistribuicao"
import { ValorAoCliente } from "@/features/estrategico/components/ValorAoCliente"
import {
  CAMPOS_COMUNICACAO,
  CAMPOS_DISTRIBUICAO,
  CAMPOS_FORCA_VENDAS,
  CAMPOS_PRECO,
  CAMPOS_PROMOCAO,
  VALORES_PRODUTO,
} from "@/features/estrategico/campos-marketing"
import { ORIENTACOES_ESTRATEGICO } from "@/features/estrategico/orientacoes"
import { useFormularioSecao } from "@/features/plano/useFormularioSecao"

export function FormularioMarketing() {
  const tela = useFormularioSecao({ secao: "marketing" })
  return (
    <TelaFormulario
      tela={tela}
      titulo="Plano de marketing"
      introducao="Como o seu negócio será percebido, comprado e lembrado. Responda com o que já sabe: é possível voltar e refinar depois."
      blocoAvaliacao="marketing"
    >
      <CartaoSecao titulo="Produto" orientacao={ORIENTACOES_ESTRATEGICO.produto} acao={<AssistenteSecao bloco="produto" />} descricao="O valor entregue ao cliente em cada aspecto e como ele se compara ao que a concorrência oferece.">
        {VALORES_PRODUTO.map((v) => (
          <ValorAoCliente key={v.nome} chave={v.nome} rotulo={v.rotulo} ajuda={v.ajuda} />
        ))}
      </CartaoSecao>
      <CartaoSecao titulo="Preço" orientacao={ORIENTACOES_ESTRATEGICO.preco} descricao="Escolha onde o seu produto se encaixa entre qualidade e preço.">
        <GrupoCampos campos={CAMPOS_PRECO} prefixo="preco" />
      </CartaoSecao>
      <CartaoSecao titulo="Promoção" orientacao={ORIENTACOES_ESTRATEGICO.promocao} acao={<AssistenteSecao bloco="promocao" />} descricao="Ações para despertar o interesse e estimular a compra.">
        <GrupoCampos campos={CAMPOS_PROMOCAO} prefixo="promocao" />
      </CartaoSecao>
      <CartaoSecao titulo="Comunicação" orientacao={ORIENTACOES_ESTRATEGICO.comunicacao} acao={<AssistenteSecao bloco="comunicacao" />} descricao="Como a mensagem do negócio chegará ao público.">
        <GrupoCampos campos={CAMPOS_COMUNICACAO} prefixo="comunicacao" />
      </CartaoSecao>
      <CartaoSecao titulo="Distribuição" orientacao={ORIENTACOES_ESTRATEGICO.distribuicao} acao={<AssistenteSecao bloco="distribuicao" />} descricao="Canais e ponto de venda que levam o produto até o cliente.">
        <CanaisDistribuicao />
        <GrupoCampos campos={CAMPOS_DISTRIBUICAO} prefixo="distribuicao" />
      </CartaoSecao>
      <CartaoSecao titulo="Força de vendas" orientacao={ORIENTACOES_ESTRATEGICO.forcaVendas} acao={<AssistenteSecao bloco="forcaVendas" />} descricao="Quem vende, como a equipe se organiza e como será preparada.">
        <GrupoCampos campos={CAMPOS_FORCA_VENDAS} prefixo="forcaVendas" />
      </CartaoSecao>
    </TelaFormulario>
  )
}
