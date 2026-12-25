"use client"

import { useQueryClient } from "@tanstack/react-query"
import { cancelar, convidar, lerAdministracao, reenviar } from "@/features/administracao/cliente-administracao"
import { TelaAdministracao } from "@/features/administracao/components/TelaAdministracao"
import { NAO_SAIU, type Convite, type DadosAdministracao } from "@/features/administracao/tipos"
import { EsperaDaLeitura, useLeitura } from "@/features/conta/leitura"
import { RecusaError } from "@/lib/api"

const queryKey = ["administracao"]

// O convite renovado fica na posição em que estava; o novo vem primeiro, como na API.
const comConvite = (convites: Convite[], novo: Convite) =>
  convites.some(({ id }) => id === novo.id) ? convites.map((c) => (c.id === novo.id ? novo : c)) : [novo, ...convites]

export function AdministracaoDaApi() {
  const queryClient = useQueryClient()
  const leitura = useLeitura(queryKey, lerAdministracao)

  async function guardar(convite: Convite) {
    // Uma releitura pedida antes da gravação traria o dado antigo de volta.
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<DadosAdministracao>(queryKey, (lido) => lido && { ...lido, convites: comConvite(lido.convites, convite) })
  }

  // A API grava o convite mesmo quando o e-mail não sai: a lista mostra a linha, e quem enviou vê a falha.
  async function enviar(pedido: Promise<Convite>) {
    const convite = await pedido
    await guardar(convite)
    if (convite.situacao === "nao-enviado") throw new RecusaError(NAO_SAIU)
  }

  // Numa recusa, o convite mudou depois da leitura, como quando a pessoa já aceitou: a lista é relida.
  // A recusa espera a releitura: antes dela, o foco voltaria a um botão que está para sair da tela.
  async function relerSeRecusar(pedido: Promise<Convite>) {
    try {
      return await pedido
    } catch (erro) {
      if (erro instanceof RecusaError) await queryClient.invalidateQueries({ queryKey })
      throw erro
    }
  }

  if (!leitura.data) return <EsperaDaLeitura leitura={leitura} variante="criarce" falha="Não foi possível carregar a administração." />

  const acoes = {
    convidar: (email: string) => enviar(convidar(email)),
    reenviar: (id: string) => enviar(relerSeRecusar(reenviar(id))),
    cancelar: (id: string) => relerSeRecusar(cancelar(id)).then(guardar),
  }
  return <TelaAdministracao dados={leitura.data} acoes={acoes} />
}
