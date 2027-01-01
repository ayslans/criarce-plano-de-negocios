const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const dataBR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })

/** O que arredonda para zero perde o sinal. O `signDisplay: "negative"` faria isso, mas falha no Firefox anterior ao 116. */
const semSinalNoZero = (texto: string) => (/[1-9]/.test(texto) ? texto : texto.replace("-", ""))

export const formatarMoeda = (v: number | null) => (v === null ? "n/d" : semSinalNoZero(moeda.format(v)))

export const formatarPercentual = (v: number | null, casas = 2) =>
  v === null
    ? "n/d"
    : semSinalNoZero(new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: casas, maximumFractionDigits: casas }).format(v))

/** O dia escrito não passa pelo fuso. Um instante vira o dia de quem lê, como em `formatarDataExtenso`. */
export const formatarData = (d: Date | string) => {
  const iso = typeof d === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(d) : null
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  return dataBR.format(typeof d === "string" ? new Date(d) : d)
}

const dataExtenso = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" })

/** "2027-01-15" vira "15 de janeiro de 2027", sem passar pelo fuso. Um instante (`Date` ou com horário) vira o dia de quem lê. */
export const formatarDataExtenso = (data: Date | string) => {
  if (data instanceof Date || data.includes("T")) return dataExtenso.format(new Date(data))
  const [ano, mes, dia] = data.split("-").map(Number)
  return dataExtenso.format(new Date(ano, mes - 1, dia))
}

const hora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" })

/** "5 de janeiro de 2027, 14:30", no fuso de quem lê. */
export const formatarDataHora = (instante: string) => `${formatarDataExtenso(instante)}, ${hora.format(new Date(instante))}`

/** O dia é o do Ceará, como no servidor. O formato sueco é AAAA-MM-DD. */
export const hojeNoCeara = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza" }).format()

const FORMATO_BR = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/

/** Converte texto em formato brasileiro ("R$ 1.234,56", "12,5%", "-300") em número; inválido vira null. */
export const parseNumeroBR = (texto: string): number | null => {
  const limpo = texto.replace(/[\s\u00a0\u202f]/g, "").replace(/^(-?)R\$/, "$1").replace(/%$/, "")
  if (!FORMATO_BR.test(limpo)) return null
  const numero = Number(limpo.replace(/\./g, "").replace(",", "."))
  return Number.isFinite(numero) ? numero : null
}
