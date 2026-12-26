"use client"

import { ShoppingCart } from "@phosphor-icons/react"
import { BarraJornada, CORPO_TELA } from "@/components/layout/BarraJornada"
import { Etiqueta } from "@/components/ui/etiqueta"
import { CartaoDocumento, TelaDocumentos } from "@/features/documentos/components/TelaDocumentos"
import { useStartupAtual } from "@/features/prototipo/components/GuardaPrototipo"
import { USUARIOS } from "@/features/prototipo/dados-iniciais"
import { documentosPara, enderecos } from "@/features/prototipo/startups"

export function DocumentosDoPrototipo() {
  const { id, jornada } = useStartupAtual()
  // Quem vem direto das boas-vindas ainda não tem perfil.
  const nome = jornada.perfil?.nome ?? USUARIOS.find((u) => u.id === id)!.nome
  return (
    <>
      <BarraJornada variante="startup" atual="documentos" />
      <main className={CORPO_TELA}>
        <TelaDocumentos
          nome={nome}
          documentos={documentosPara(jornada).map((documento) => ({ ...documento, ...enderecos(id, documento.tipo), podeEnviar: true }))}
          outros={
            <CartaoDocumento Icone={ShoppingCart} titulo="Lista de Compras" resumo="Componentes que a startup precisa adquirir para o protótipo." origem="Enviada pelo mentor">
              <Etiqueta>Aguardando o mentor</Etiqueta>
            </CartaoDocumento>
          }
        />
      </main>
    </>
  )
}
