import { useEffect, useRef, useState } from "react"
import { ItensPorCorrigirError, salvarLista } from "@/features/lista/salvar-lista"
import { novaChave } from "@/features/plano/cliente-planos"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"
import { listaEmEdicao, produtoDe, receberLista } from "@/stores/useListasStore"

const semTexto = (erro: unknown) =>
  erro instanceof RecusaError || erro instanceof SessaoExpiradaError ? erro : new RecusaError("Não foi possível pesquisar agora. A lista não foi alterada.")

/**
 * A pesquisa de preços, um item por vez. A edição continua livre: cada resposta só atualiza as ofertas.
 * `aoRecusar`: a autorização ou o vínculo podem ter mudado em outro lugar.
 */
export function usePesquisa(startup: string, aoRecusar: () => void) {
  const [ativa, setAtiva] = useState(false)
  const [atual, setAtual] = useState<string>()
  const [falha, setFalha] = useState<{ item?: string; erro: Error }>()
  const controle = useRef<AbortController>(null)
  // Sem resposta, a repetição usa a mesma chave, e o servidor não pesquisa de novo o que já concluiu.
  const chaves = useRef(new Map<string, string>())

  useEffect(() => () => controle.current?.abort(), [])

  function encerrar() {
    setAtiva(false)
    setAtual(undefined)
  }

  async function pesquisar(so?: string) {
    const { signal } = (controle.current = new AbortController())
    setFalha(undefined)
    setAtiva(true)
    let emCurso: string | undefined
    try {
      for (const id of so ? [so] : (listaEmEdicao(startup)?.itens ?? []).map((item) => item.id)) {
        await salvarLista(startup).catch((erro) => {
          if (!(erro instanceof ItensPorCorrigirError)) throw erro
        })
        const lista = listaEmEdicao(startup)
        const item = lista?.salva.itens.find((salvo) => salvo.id === id)
        if (signal.aborted) return
        if (!lista || !item || (!so && item.ofertas.length > 0)) continue
        emCurso = id
        setAtual(id)
        const pedido = `${id}/${produtoDe(item)}`
        const chave = chaves.current.get(pedido) ?? novaChave()
        chaves.current.set(pedido, chave)
        try {
          receberLista(startup, lista.servico, await lista.servico.pesquisar(id, chave, signal))
          chaves.current.delete(pedido)
        } catch (erro) {
          if (erro instanceof RecusaError) chaves.current.delete(pedido)
          // Removido enquanto era pesquisado.
          if (!signal.aborted && listaEmEdicao(startup)?.itens.some((outro) => outro.id === id)) throw erro
        }
        emCurso = undefined
        if (signal.aborted) return
      }
    } catch (erro) {
      if (signal.aborted) return
      setFalha({ item: emCurso, erro: emCurso ? semTexto(erro) : (erro as Error) })
      if (emCurso && erro instanceof RecusaError) aoRecusar()
    } finally {
      if (controle.current?.signal === signal) encerrar()
    }
  }

  function parar() {
    controle.current?.abort()
    encerrar()
  }

  return { ativa, atual, falha, pesquisar, parar }
}
