import { humanizar, ROTULOS_CAMPO, ROTULOS_VALOR } from "./rotulos-relatorio"

const vazio = (valor: unknown): boolean =>
  valor === null ||
  valor === undefined ||
  (typeof valor === "string" && valor.trim() === "") ||
  (Array.isArray(valor) ? valor.every(vazio) : typeof valor === "object" && Object.values(valor).every(vazio))

const rotuloDe = (chave: string) => ROTULOS_CAMPO[chave] ?? humanizar(chave)
const valorDe = (texto: string) => ROTULOS_VALOR[texto] ?? texto

/** Mostra só o que foi preenchido, em ordem de schema. Não há layout próprio por campo: o texto é do empreendedor. */
export function BlocoTexto({ valor, nivel = 0 }: { valor: unknown; nivel?: number }) {
  if (vazio(valor)) return null
  if (typeof valor === "string") return <p className="whitespace-pre-line text-texto">{valorDe(valor)}</p>
  if (Array.isArray(valor)) {
    return (
      <ul className="flex flex-col gap-2 pl-4">
        {valor.filter((item) => !vazio(item)).map((item, i) => (
          <li key={i} className="list-disc marker:text-texto-suave">
            <BlocoTexto valor={item} nivel={nivel + 1} />
          </li>
        ))}
      </ul>
    )
  }
  if (typeof valor !== "object" || valor === null) return <p className="text-texto">{String(valor)}</p>
  return (
    <dl className="flex flex-col gap-3">
      {Object.entries(valor).filter(([, v]) => !vazio(v)).map(([chave, v]) => (
        <div key={chave} className="flex flex-col gap-1">
          <dt className={nivel === 0 ? "font-heading text-base font-semibold text-texto" : "text-sm font-semibold text-texto-suave"}>{rotuloDe(chave)}</dt>
          <dd className="pl-0"><BlocoTexto valor={v} nivel={nivel + 1} /></dd>
        </div>
      ))}
    </dl>
  )
}
