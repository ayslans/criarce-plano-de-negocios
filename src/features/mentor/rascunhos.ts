import type { Parecer } from "@/features/documentos/tipos"

export type ParecerEmEdicao = { resultado: Parecer["resultado"]; orientacao: string; prazo: string }

// Só na memória da página: o parecer é confidencial e não vai para o armazenamento do navegador.
const rascunhos = new Map<string, ParecerEmEdicao>()
const antesDeFechar = (evento: BeforeUnloadEvent) => evento.preventDefault()

// Só enquanto há texto: em alguns navegadores, a escuta impede guardar a página para o Voltar.
const vigiar = () =>
  rascunhos.size ? window.addEventListener("beforeunload", antesDeFechar) : window.removeEventListener("beforeunload", antesDeFechar)

export const lerRascunho = (documento: string) => rascunhos.get(documento)
export const haRascunho = () => rascunhos.size > 0

/** O parecer por enviar de um documento. Sem valores, ele deixa de existir: foi enviado ou descartado. */
export function guardarRascunho(documento: string, valores?: ParecerEmEdicao) {
  if (valores) rascunhos.set(documento, valores)
  else rascunhos.delete(documento)
  vigiar()
}

export function descartarRascunhos() {
  rascunhos.clear()
  vigiar()
}
