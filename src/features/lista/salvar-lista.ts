import type { Lista } from "@/features/lista/tipos"
import { novaChave } from "@/features/plano/cliente-planos"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"
import { conferirItem, listaEmEdicao, listasPorSalvar, mostrarSalva, mudarLista, paraGravar, porGravar, receberGravacao } from "@/stores/useListasStore"

/** Tudo o que podia ser gravado foi. Falta corrigir um item. */
export class ItensPorCorrigirError extends RecusaError {}

async function enviar(startup: string, keepalive: boolean): Promise<void> {
  const lista = listaEmEdicao(startup)
  if (!lista) return
  const envio = lista.envio ?? { versao: lista.salva.versao, itens: paraGravar(lista), chave: novaChave() }
  mudarLista(startup, () => ({ envio, estado: "salvando" }))
  try {
    receberGravacao(startup, envio, await lista.servico.gravar(envio, keepalive))
  } catch (erro) {
    const recusa = erro instanceof RecusaError
    mudarLista(startup, (atual) => ({
      estado: "erro",
      envio: recusa ? undefined : atual.envio,
      conflito: recusa && erro.motivo === "lista_alterada" ? {} : undefined,
      sessaoExpirada: erro instanceof SessaoExpiradaError,
    }))
    throw erro
  }
}

const emVoo = new Map<string, Promise<void>>()

/** Uma gravação de cada vez: quem pede durante outra recebe o resultado dela. */
function gravar(startup: string, keepalive: boolean): Promise<void> {
  const anterior = emVoo.get(startup)
  if (anterior) return anterior
  const pedido = enviar(startup, keepalive).finally(() => emVoo.delete(startup))
  emVoo.set(startup, pedido)
  return pedido
}

/** Grava até não restar nada, com o que for escrito durante o envio. Lança se falhar, se houver uma escolha pendente ou um item por corrigir. */
export async function salvarLista(startup: string, keepalive = false): Promise<void> {
  for (;;) {
    const lista = listaEmEdicao(startup)
    if (!lista) return
    if (lista.conflito) throw new RecusaError("Escolha, no aviso do topo, qual texto fica.")
    if (!lista.envio && !porGravar(lista)) {
      if (lista.itens.every((item) => conferirItem(item).success)) return
      throw new ItensPorCorrigirError("Corrija os campos destacados.")
    }
    await gravar(startup, keepalive)
  }
}

/** Antes de encerrar a sessão. */
export async function salvarListas(): Promise<void> {
  const resultados = await Promise.allSettled(listasPorSalvar().map((startup) => salvarLista(startup)))
  // Um item novo e vazio não impede a saída.
  if (listasPorSalvar().length === 0) return
  throw resultados.find((resultado) => resultado.status === "rejected")?.reason ?? new Error("Há itens por salvar")
}

async function relerSalva(startup: string): Promise<Lista> {
  const lida = await listaEmEdicao(startup)?.servico.ler()
  if (!lida) throw new Error("Sem acesso à lista")
  return lida
}

export const verListaSalva = async (startup: string) => mostrarSalva(startup, await relerSalva(startup))

/** Grava os itens da pessoa sobre a versão que acabou de ler. */
export async function manterMinhaLista(startup: string): Promise<void> {
  const salva = await relerSalva(startup)
  mudarLista(startup, () => ({ conflito: undefined, salva, estado: "pendente" }))
  // A falha fica na situação do salvamento.
  void salvarLista(startup).catch(() => undefined)
}
