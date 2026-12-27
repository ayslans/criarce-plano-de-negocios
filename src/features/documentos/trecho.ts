import { hashKey } from "@tanstack/react-query"
import { humanizar, ROTULOS_CAMPO, ROTULOS_VALOR } from "@/features/plano/components/rotulos-relatorio"

const textoDe = (valor: unknown) => {
  if (typeof valor === "boolean") return valor ? "Sim" : "Não"
  return typeof valor === "number" ? valor.toLocaleString("pt-BR", { maximumFractionDigits: 6 }) : (ROTULOS_VALOR[String(valor)] ?? String(valor))
}

/** Uma linha por campo de `meu` que difere do texto enviado. Campo esvaziado não tem o que copiar. */
export function trechoNaoEnviado(meu: unknown, enviado: unknown, caminho: string[] = []): string[] {
  if (meu === null || meu === undefined || meu === "" || hashKey([meu]) === hashKey([enviado])) return []
  if (typeof meu !== "object") return [`${caminho.join(", ")}: ${textoDe(meu)}`]
  const nomear = (chave: string) => (Array.isArray(meu) ? `item ${Number(chave) + 1}` : (ROTULOS_CAMPO[chave] ?? humanizar(chave)))
  return Object.entries(meu).flatMap(([chave, valor]) =>
    trechoNaoEnviado(valor, (enviado as Record<string, unknown> | undefined)?.[chave], [...caminho, nomear(chave)]),
  )
}
