import type { QueryClient } from "@tanstack/react-query"
import { gravarTexto, lerTexto, type TextoAberto } from "@/features/documentos/cliente-textos"
import type { TipoDeTexto } from "@/features/documentos/secoes"
import { CHAVE_DOCUMENTOS, pausar } from "@/features/documentos/situacao"
import { ATRASO_AUTOSAVE_MS, ConflitoError, documentoDaVersao, motivoDaPausa, novaChave, versaoPosterior } from "@/features/plano/cliente-planos"
import { RecusaError, SessaoExpiradaError } from "@/lib/api"
import { cabeNaSecao, mudarSecao, porSalvar, secaoEmEdicao, textosPorSalvar, useTextosStore } from "@/stores/useTextosStore"

export const chaveDoTexto = (tipo: TipoDeTexto) => ["texto", tipo]

export class TextoLongoError extends Error {}

/** Sem uma escolha pendente, há o que mandar ao servidor. */
const porGravar = (tipo: TipoDeTexto, campo: string) => {
  const secao = secaoEmEdicao(tipo, campo)
  return secao !== undefined && !secao.conflito && porSalvar(secao)
}

async function guardarResposta(queryClient: QueryClient, lido: TextoAberto) {
  const queryKey = chaveDoTexto(lido.tipo)
  const nasceu = !queryClient.getQueryData<TextoAberto>(queryKey)?.versao
  // Uma leitura pedida antes desta gravação traria o texto antigo de volta.
  await queryClient.cancelQueries({ queryKey })
  // A resposta repetida de um reenvio traz a versão daquela gravação, que pode já não ser a última.
  queryClient.setQueryData<TextoAberto>(queryKey, (atual) => (atual?.versao && lido.versao && versaoPosterior(atual.versao, lido.versao) ? atual : lido))
  // De "Não iniciado" para "Em preenchimento".
  if (nasceu) void queryClient.invalidateQueries({ queryKey: CHAVE_DOCUMENTOS })
}

async function enviar(queryClient: QueryClient, tipo: TipoDeTexto, campo: string, keepalive: boolean): Promise<void> {
  const secao = secaoEmEdicao(tipo, campo)
  if (!secao || !porGravar(tipo, campo)) return
  if (!secao.envio && !cabeNaSecao(secao.atual)) throw new TextoLongoError("Texto acima do limite")
  const envio = secao.envio ?? { texto: secao.atual, base: secao.base, chave: novaChave() }
  // A pausa ou uma troca de conta pode retirar o envio enquanto a resposta não chega.
  const aindaVale = () => secaoEmEdicao(tipo, campo)?.envio === envio
  mudarSecao(tipo, campo, () => ({ envio, estado: "salvando" }))
  try {
    const lido = await gravarTexto(tipo, campo, envio, keepalive)
    useTextosStore.setState({ sessaoExpirada: false })
    mudarSecao(tipo, campo, ({ atual, conflito }) => {
      if (!aindaVale()) return conflito?.meu === envio.texto ? { conflito: undefined, estado: "salvo" } : {}
      const estado = atual === envio.texto ? "salvo" : cabeNaSecao(atual) ? "pendente" : "erro"
      return { envio: undefined, salvo: envio.texto, base: lido.versao, estado, salvoEm: new Date() }
    })
    await guardarResposta(queryClient, lido)
  } catch (erro) {
    if (erro instanceof SessaoExpiradaError) useTextosStore.setState({ sessaoExpirada: true })
    if (aindaVale()) {
      const conflito = erro instanceof ConflitoError ? { motivo: erro.motivo } : undefined
      const definitiva = conflito || erro instanceof RecusaError
      mudarSecao(tipo, campo, () => ({ estado: "erro", conflito, envio: definitiva ? undefined : envio }))
    }
    if (erro instanceof ConflitoError && motivoDaPausa(erro.motivo)) pausar(queryClient, tipo, erro.motivo)
    throw erro
  }
}

const emVoo = new Map<string, Promise<void>>()

/** Uma gravação por seção de cada vez: quem pede durante outra recebe o resultado dela. */
export function gravarSecao(queryClient: QueryClient, tipo: TipoDeTexto, campo: string, keepalive = false): Promise<void> {
  const id = `${tipo}/${campo}`
  const anterior = emVoo.get(id)
  if (anterior) return anterior
  const pedido = enviar(queryClient, tipo, campo, keepalive).finally(() => emVoo.delete(id))
  emVoo.set(id, pedido)
  return pedido
}

const timers = new Map<string, ReturnType<typeof setTimeout>>()

/** Depois da última tecla. A falha fica na situação da seção, e a próxima edição, a saída do campo ou a volta à aba tentam de novo. */
export function agendarTexto(queryClient: QueryClient, tipo: TipoDeTexto, campo: string, espera = ATRASO_AUTOSAVE_MS) {
  const id = `${tipo}/${campo}`
  clearTimeout(timers.get(id))
  const gravar = () =>
    gravarSecao(queryClient, tipo, campo)
      .then(() => {
        // Texto escrito durante o envio.
        if (porGravar(tipo, campo)) agendarTexto(queryClient, tipo, campo)
        // O servidor voltou a responder: as seções que falharam vão de novo.
        for (const outra of textosPorSalvar()) {
          const falhou = secaoEmEdicao(outra.tipo, outra.campo)?.estado === "erro" && porGravar(outra.tipo, outra.campo)
          if (falhou && outra.campo !== campo) agendarTexto(queryClient, outra.tipo, outra.campo, 0)
        }
      })
      .catch(() => undefined)
  if (espera === 0) return void gravar()
  timers.set(id, setTimeout(gravar, espera))
}

/** Grava os textos até não restar nenhum. Lança se algum falhar ou depender de uma escolha. */
export async function salvarTextos(queryClient: QueryClient, { tipo: so, keepalive }: { tipo?: TipoDeTexto; keepalive?: boolean } = {}): Promise<void> {
  // Repete enquanto houver edição feita durante o envio.
  for (;;) {
    const fila = textosPorSalvar().filter(({ tipo }) => !so || tipo === so)
    if (fila.length === 0) return
    const livres = fila.filter(({ tipo, campo }) => porGravar(tipo, campo))
    if (livres.length === 0) throw new Error("Há seções em conflito")
    const resultados = await Promise.allSettled(livres.map(({ tipo, campo }) => gravarSecao(queryClient, tipo, campo, keepalive)))
    const falha = resultados.find((resultado) => resultado.status === "rejected")
    if (falha) throw falha.reason
  }
}

/** Lê o texto salvo da seção em conflito. Devolve `undefined` se não há mais o que escolher. */
async function lerSalvo(queryClient: QueryClient, tipo: TipoDeTexto, campo: string): Promise<TextoAberto | undefined> {
  const lido = await lerTexto(tipo)
  const secao = secaoEmEdicao(tipo, campo)
  if (secao?.conflito?.motivo !== "secao_alterada") return
  // A leitura trouxe outro documento, ou nenhum. Só o servidor sabe se o texto ainda pode ir para lá: ele decide com a base antiga.
  if (documentoDaVersao(lido.versao ?? undefined) !== documentoDaVersao(secao.base ?? undefined)) {
    mudarSecao(tipo, campo, () => ({ conflito: undefined }))
    await gravarSecao(queryClient, tipo, campo).catch((erro) => {
      if (erro instanceof ConflitoError) return
      mudarSecao(tipo, campo, () => ({ conflito: secao.conflito }))
      throw erro
    })
    if (secaoEmEdicao(tipo, campo)?.conflito?.motivo !== "secao_alterada") return
  }
  return lido
}

/** "Ver o texto do colega": guarda o da pessoa e mostra o que está salvo. */
export async function verTextoSalvo(queryClient: QueryClient, tipo: TipoDeTexto, campo: string): Promise<void> {
  const lido = await lerSalvo(queryClient, tipo, campo)
  if (!lido) return
  const texto = lido.secoes[campo]
  mudarSecao(tipo, campo, ({ atual }) => ({ conflito: { motivo: "secao_alterada", meu: atual }, salvo: texto, atual: texto, base: lido.versao }))
}

/** "Manter o meu": grava o texto da pessoa sobre a versão que acabou de ler. */
export async function manterMeuTexto(queryClient: QueryClient, tipo: TipoDeTexto, campo: string): Promise<void> {
  const lido = await lerSalvo(queryClient, tipo, campo)
  if (!lido) return
  const salvo = lido.secoes[campo]
  mudarSecao(tipo, campo, ({ atual }) => ({ conflito: undefined, salvo, base: lido.versao, estado: atual === salvo ? "salvo" : "pendente" }))
  agendarTexto(queryClient, tipo, campo, 0)
}

export const usarTextoSalvo = (tipo: TipoDeTexto, campo: string) => mudarSecao(tipo, campo, () => ({ conflito: undefined, estado: "salvo" }))

export const voltarAoMeuTexto = (tipo: TipoDeTexto, campo: string) =>
  mudarSecao(tipo, campo, ({ atual, conflito }) => ({ atual: conflito?.meu ?? atual, conflito: { motivo: "secao_alterada" } }))
