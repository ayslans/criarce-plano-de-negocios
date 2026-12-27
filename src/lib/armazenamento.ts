type Armazenamento = Pick<Storage, "getItem" | "setItem" | "removeItem">

const criarMemoria = (): Armazenamento => {
  const itens = new Map<string, string>()
  return {
    getItem: (chave) => itens.get(chave) ?? null,
    setItem: (chave, valor) => void itens.set(chave, valor),
    removeItem: (chave) => void itens.delete(chave),
  }
}

const memoria = criarMemoria()
const memoriaDaAba = criarMemoria()

/** Com o acesso bloqueado, o navegador lança erro só de ler `window.localStorage`: os dados ficam na memória da página. */
export function armazenamentoLocal(): Armazenamento {
  try {
    return window.localStorage
  } catch {
    return memoria
  }
}

export function armazenamentoDaAba(): Armazenamento {
  try {
    return window.sessionStorage
  } catch {
    return memoriaDaAba
  }
}

export const semPersistencia = () => armazenamentoLocal() === memoria
