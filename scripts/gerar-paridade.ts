// Casos que o schema em Pydantic precisa aceitar ou recusar como o Zod. Determinístico: o CI regera e compara.
import { writeFileSync } from "node:fs"
import type { z } from "zod"
import { CANAIS_DISTRIBUICAO, POSICIONAMENTOS_PRECO } from "@/features/estrategico/schema"
import { ATIVIDADES_SIMPLES } from "@/features/financeiro/schema"
import { MAX_TEXTO, textoSchema } from "@/features/documentos/textos"
import { FASES } from "@/features/jornada/fases"
import { itemSchema } from "@/features/lista/schema"
import { SELOS } from "@/features/jornada/selos"
import { CICLOS_VIDA } from "@/features/mercado/schema"
import { verificarCompletude } from "@/features/plano/completude"
import { AVALIACOES, businessPlanSchema, secaoSchemas } from "@/features/plano/schema"
import { schemasSalvaveis, type SecaoSalvavel } from "@/features/plano/secoes-salvaveis"

type Objeto = Record<string, unknown>
type Caminho = (string | number)[]
type Secao = SecaoSalvavel | "plano"

const schemas: Record<Secao, z.ZodType> = { ...(schemasSalvaveis as Record<SecaoSalvavel, z.ZodType>), plano: businessPlanSchema }
const SECOES = Object.keys(secaoSchemas) as SecaoSalvavel[]
const DATA = "2026-01-05"
const TEXTO = "  Ação 🚀  "

const eObjeto = (v: unknown): v is Objeto => typeof v === "object" && v !== null && !Array.isArray(v)
// Sem data fixa, o padrão do dia atual mudaria o arquivo a cada geração.
const comData = (secao: Secao, v: unknown): unknown => {
  if (!eObjeto(v)) return v
  if (secao === "financeiro") return { dataInicio: DATA, ...v }
  if (secao !== "plano") return v
  const { financeiro = {} } = v
  return { ...v, financeiro: comData("financeiro", financeiro) }
}

const casos: string[] = []
const nomes = new Set<string>()
function caso(nome: string, secao: Secao, bruta: unknown) {
  if (nomes.has(nome)) throw new Error(`Caso repetido: ${nome}`)
  nomes.add(nome)
  const entrada: unknown = JSON.parse(JSON.stringify(bruta))
  const r = schemas[secao].safeParse(entrada)
  casos.push(JSON.stringify({ nome, secao, entrada, valido: r.success, saida: r.success ? r.data : null }))
}

function definir(alvo: unknown, caminho: Caminho, valor: unknown): unknown {
  if (!caminho.length) return valor
  const [chave, ...resto] = caminho
  if (typeof chave === "number") {
    const lista = Array.isArray(alvo) ? [...alvo] : []
    lista[chave] = definir(lista[chave], resto, valor)
    return lista
  }
  const objeto = eObjeto(alvo) ? alvo : {}
  return { ...objeto, [chave]: definir(objeto[chave], resto, valor) }
}

// Só o ramo alterado, com o que o schema exige: o resto vem dos padrões e o arquivo fica menor.
function podar(v: unknown, caminho: Caminho): unknown {
  const [chave, ...resto] = caminho
  if (chave === undefined) return v
  if (Array.isArray(v)) return v.map((item, i) => (i === chave ? podar(item, resto) : item))
  const objeto = v as Objeto
  const mantidas = Object.keys(objeto).filter((k) => k === chave || k === "tipo" || k === "atividade" || k === "dataInicio")
  return Object.fromEntries(mantidas.map((k) => [k, k === chave ? podar(objeto[k], resto) : objeto[k]]))
}

const LISTAS: [SecaoSalvavel, string, number | null][] = [
  ["fofa", "forcas", null], ["fofa", "fraquezas", null], ["fofa", "oportunidades", null], ["fofa", "ameacas", null],
  ["marketing", "distribuicao.canais", null],
  ["mercado", "fornecedores", 19], ["mercado", "concorrentes", 10],
  ["financeiro", "investimentoFixo.construcoes.itens", 1], ["financeiro", "investimentoFixo.maquinas.itens", 10],
  ["financeiro", "investimentoFixo.moveis.itens", 10], ["financeiro", "investimentoFixo.computadores.itens", 10],
  ["financeiro", "investimentoFixo.taxaFranquia.itens", 1], ["financeiro", "investimentoFixo.veiculos.itens", 3],
  ["financeiro", "investimentoFixo.outros.itens", 10], ["financeiro", "faturamento.produtos", 101],
  ["financeiro", "faturamento.servicos", 64], ["financeiro", "maoDeObra.funcionarios", 11], ["financeiro", "custosFixos.outros", 35],
  ["financeiro", "outrosCustosVariaveis.comissoes", 10], ["financeiro", "outrosCustosVariaveis.cartoes", 8],
  ["financeiro", "outrosCustosVariaveis.outros", 10],
]

const ENUMS: [SecaoSalvavel, string, readonly string[]][] = [
  ["marketing", "preco.posicionamento", POSICIONAMENTOS_PRECO],
  ["marketing", "produto.qualidade.posicao", ["INFERIOR", "IGUAL", "SUPERIOR"]],
  ["marketing", "distribuicao.canais.0", CANAIS_DISTRIBUICAO],
  ["mercado", "necessidades.cicloVida", CICLOS_VIDA],
  ["mercado", "concorrentes.0.tipo", ["DIRETO", "INDIRETO"]],
  ["financeiro", "indicadores.capitalGiro", ["CICLO_FINANCEIRO", "SALDO_BALANCO"]],
  ["financeiro", "regimeTributario.atividades.0.atividade", ATIVIDADES_SIMPLES],
  ["avaliacoes", "sumario", AVALIACOES],
]

const caminhoDe = (texto: string): Caminho => texto.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p))
const atividade = { atividade: "Comércio", receitaMensal: 1 }

// Um exemplar de cada seção com todos os campos preenchidos e um item em cada lista.
function preencher(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(preencher)
  if (eObjeto(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, preencher(x)]))
  if (v === "") return TEXTO
  return v === 0 ? 1 : v
}

function cheio(secao: SecaoSalvavel): unknown {
  if (secao === "avaliacoes") return { sumario: "Bom" }
  let semente: unknown = {}
  for (const [s, lista] of LISTAS) if (s === secao) semente = definir(semente, caminhoDe(lista), s === "fofa" ? ["x"] : s === "marketing" ? ["INTERNET"] : [{}])
  if (secao === "financeiro") semente = definir(semente, ["regimeTributario"], { tipo: "SIMPLES", atividades: [atividade] })
  let valor = preencher(schemas[secao].parse(comData(secao, semente)))
  for (const [s, campo, opcoes] of ENUMS) if (s === secao) valor = definir(valor, caminhoDe(campo), opcoes[0])
  if (secao === "marketing") for (const k of Object.keys((valor as { produto: Objeto }).produto)) valor = definir(valor, ["produto", k, "posicao"], "IGUAL")
  if (secao === "financeiro") valor = definir(valor, ["maoDeObra", "aliquotaEncargos"], 0.5)
  return valor
}

// Troca cada nó do exemplar por valores que separam um tipo ou limite do outro.
function variar(secao: SecaoSalvavel, rotulo: string, base: unknown, no: unknown, caminho: Caminho) {
  const probar = (nome: string, valor: unknown) =>
    caso(`${rotulo} ${caminho.join(".")} ${nome}`, secao, comData(secao, definir(podar(base, caminho), caminho, valor)))
  if (Array.isArray(no)) {
    probar("nulo", null)
    probar("objeto", {})
    return variar(secao, rotulo, base, no[0], [...caminho, 0])
  }
  if (eObjeto(no)) {
    probar("nulo", null)
    probar("lista", [])
    probar("texto", "x")
    probar("campo desconhecido", { ...no, desconhecido: { a: [1] } })
    for (const [k, v] of Object.entries(no)) variar(secao, rotulo, base, v, [...caminho, k])
    return
  }
  probar("nulo", null)
  if (typeof no === "string") return probar("tipo trocado", 5)
  probar("texto", "10")
  for (const n of [-1.5, -0.5, 1.5, 100.5]) probar(String(n), n)
}

const exemplos: Partial<Record<SecaoSalvavel, unknown>> = {}
// O script de exemplo grava pela API: um `fetch` falso recolhe o que ele enviaria.
const fetchReal = globalThis.fetch
globalThis.fetch = async (url, opcoes) => {
  const secao = String(url).split("/sections/")[1] as SecaoSalvavel | undefined
  if (secao) exemplos[secao] = JSON.parse(String(opcoes?.body))
  return Response.json({ id: "exemplo" })
}
const log = console.log
console.log = () => {}
const script: string = "./criar-plano-exemplo.mjs"
await import(script)
globalThis.fetch = fetchReal
console.log = log

const identificacao = { id: "exemplo", nome: "Plano 🚀", criadoEm: "2026-01-02T03:04:05.006Z", atualizadoEm: "2026-01-02T03:04:05.006Z" }

for (const secao of [...SECOES, "avaliacoes" as const]) {
  const exemplar = cheio(secao)
  caso(`${secao} vazio`, secao, comData(secao, {}))
  caso(`${secao} cheio`, secao, exemplar)
  caso(`${secao} exemplo`, secao, comData(secao, exemplos[secao]))
  for (const [nome, v] of [["nulo", null], ["lista", []], ["texto", "x"], ["número", 1], ["booleano", true]] as const) caso(`${secao} raiz ${nome}`, secao, v)
  if (secao !== "avaliacoes") variar(secao, secao, exemplar, exemplar, [])
}

for (const [secao, campo, max] of LISTAS) {
  const texto = secao === "fofa" ? "x" : secao === "marketing" ? "INTERNET" : null
  const item = texto ?? (campo.endsWith("atividades") ? atividade : {})
  const com = (n: number, x: unknown) => comData(secao, definir({}, caminhoDe(campo), Array.from({ length: n }, () => x)))
  caso(`${secao} ${campo} item vazio`, secao, com(1, {}))
  if (max === null) {
    caso(`${secao} ${campo} texto emoji`, secao, com(2, texto === "x" ? TEXTO : item))
    continue
  }
  caso(`${secao} ${campo} máximo`, secao, com(max, item))
  caso(`${secao} ${campo} máximo mais um`, secao, com(max + 1, item))
}

for (const [secao, campo, opcoes] of ENUMS) {
  const base = secao === "financeiro" && campo.startsWith("regime") ? { regimeTributario: { tipo: "SIMPLES", atividades: [atividade] } } : {}
  for (const v of [...opcoes, "FORA_DA_LISTA", opcoes[0].toLowerCase(), `${opcoes[0]} `, "", null, 1])
    caso(`${secao} ${campo} enum ${JSON.stringify(v)}`, secao, comData(secao, definir(base, caminhoDe(campo), v)))
}

const financeiro = (nome: string, campo: string, v: unknown) => caso(`financeiro ${nome}`, "financeiro", comData("financeiro", definir({}, caminhoDe(campo), v)))

for (const tipo of ["MEI", "SIMPLES", "PRESUMIDO", "REAL"]) {
  const regime = {
    tipo, ocupacao: TEXTO, atividades: Array.from({ length: 12 }, () => atividade), aliquotaIss: 0.02,
    icmsVendasSulSudeste: 1, icmsVendasNorteNordeste: 2, icmsComprasSulSudeste: 3, icmsComprasNorteNordeste: 4,
  }
  const base = { dataInicio: DATA, regimeTributario: regime }
  financeiro(`regime ${tipo} só o tipo`, "regimeTributario", { tipo })
  financeiro(`regime ${tipo} cheio`, "regimeTributario", regime)
  financeiro(`regime ${tipo} com 13 atividades`, "regimeTributario", { tipo, atividades: [...regime.atividades, atividade] })
  financeiro(`regime ${tipo} atividade sem receita`, "regimeTributario", { tipo, atividades: [{ atividade: "Comércio" }] })
  financeiro(`regime ${tipo} atividade vazia`, "regimeTributario", { tipo, atividades: [{}] })
  variar("financeiro", `regime ${tipo}`, base, regime, ["regimeTributario"])
}
for (const [nome, v] of [["sem tipo", { atividades: [] }], ["tipo desconhecido", { tipo: "LALUR" }], ["tipo nulo", { tipo: null }], ["tipo numérico", { tipo: 1 }], ["tipo minúsculo", { tipo: "mei" }], ["ausente", undefined]] as const)
  financeiro(`regime ${nome}`, "regimeTributario", v)

const INTEIROS = ["10.0", "10.5", '"10"', "true", "-1", "-0", "1e2", "9007199254740991", "9007199254740992", "9007199254740993", "1e300"]
for (const campo of ["prazosEstoques.diasEstoque", "maoDeObra.funcionarios.0.quantidade", "financiamentos.principal.prazo", "indicadores.diasUteis", "prazosEstoques.estoqueInicial"])
  for (const bruto of INTEIROS) financeiro(`${campo} = ${bruto}`, campo, JSON.parse(bruto))
for (const n of [0, 1, 31, 32]) financeiro(`diasUteis ${n}`, "indicadores.diasUteis", n)
for (const n of [0, 1, 1.0001, -0.0001]) financeiro(`fração ${n}`, "indicadores.tma", n)
for (const n of [0, 100, 100.0001]) financeiro(`percentual ${n}`, "prazosEstoques.percentualPrazoVenda", n)
for (const n of [-1, -1.0001, 2]) financeiro(`variação ${n}`, "sazonalidade.anos", Array.from({ length: 5 }, () => ({ variacaoCustoFixo: n })))
for (const n of [0, 4, 5, 6]) financeiro(`${n} anos`, "sazonalidade.anos", Array.from({ length: n }, () => ({})))
for (const campo of ["estagio", "indice"])
  for (const n of [0, 11, 12, 13])
    financeiro(`${campo} com ${n} itens`, "sazonalidade.anos", Array.from({ length: 5 }, () => ({ [campo]: Array(n).fill(2) })))
for (const v of ["NA", "na", "", -1, null, 0, 1.5])
  for (const campo of ["estagio", "indice"])
    financeiro(`${campo} ${JSON.stringify(v)}`, "sazonalidade.anos", Array.from({ length: 5 }, () => ({ [campo]: Array(12).fill(v) })))
for (const n of [3, 4, 5]) financeiro(`realização com ${n} itens`, "indicadores.realizacaoPrevisto", Array(n).fill(1))
for (const v of [DATA, "2026-13-99", "2026-1-5", "01/03/2027", "", "2026-01-05\n", " 2026-01-05", "２０２６-01-05", "٢٠٢٦-01-05", "2026-01-05T00:00:00Z", null, 20260105])
  financeiro(`dataInicio ${JSON.stringify(v)}`, "dataInicio", v)
for (const v of [null, 0, 1, 1.0001]) financeiro(`encargos ${v}`, "maoDeObra.aliquotaEncargos", v)

for (const [nome, v] of [["vazio", ""], ["espaços", " \t\u00a0\ufeff "], ["emoji", "🚀".repeat(200)], ["surrogate solto", "a\ud800b"], ["nulo byte", "\u0000"]] as const) {
  caso(`texto ${nome}`, "capa", { empresa: v })
  caso(`texto em lista ${nome}`, "fofa", { forcas: [v] })
  caso(`texto como chave ${nome}`, "avaliacoes", { [v]: "Bom" })
  caso(`texto como campo desconhecido ${nome}`, "capa", { [v]: v })
}
caso("avaliacoes __proto__", "avaliacoes", JSON.parse('{"__proto__": "Bom", "constructor": "Bom"}'))
caso("avaliacoes __proto__ com valor inválido", "avaliacoes", JSON.parse('{"__proto__": 1}'))
caso("avaliacoes valor inválido", "avaliacoes", { sumario: "Bom", mercado: "Ruim" })
caso("capa __proto__", "capa", JSON.parse('{"__proto__": {"empresa": "x"}}'))

const completo = comData("plano", { ...identificacao, ...Object.fromEntries([...SECOES, "avaliacoes" as const].map((s) => [s, cheio(s)])) }) as Objeto
caso("plano padrão", "plano", comData("plano", identificacao))
caso("plano cheio", "plano", completo)
caso("plano exemplo", "plano", comData("plano", { ...identificacao, ...exemplos }))
caso("plano campo desconhecido", "plano", comData("plano", { ...identificacao, extra: 1 }))
for (const campo of Object.keys(identificacao)) {
  for (const [nome, v] of [["ausente", undefined], ["nulo", null], ["numérico", 1], ["vazio", ""], ["emoji", "🚀"]] as const)
    caso(`plano ${campo} ${nome}`, "plano", comData("plano", { ...identificacao, [campo]: v }))
}
for (const secao of [...SECOES, "avaliacoes"]) caso(`plano ${secao} nulo`, "plano", { ...completo, [secao]: null })

// O que falta para enviar o plano: a tela e o servidor precisam concordar.
const PONTOS: [string, Caminho, unknown][] = [
  ["resumo", ["sumario", "resumoNegocio"], TEXTO],
  ["investimento", ["financeiro", "investimentoFixo", "moveis", "itens"], [{}]],
  ["faturamento", ["financeiro", "faturamento", "produtos"], [{}]],
  ["custos", ["financeiro", "custosFixos", "agua"], 0.01],
]
const semCustos: Caminho = ["financeiro", "custosFixos"]
const essencial = PONTOS.reduce<unknown>((plano, [, caminho, valor]) => definir(plano, caminho, valor), identificacao)
const incompletos: string[] = []
function completude(nome: string, bruto: unknown) {
  const entrada = comData("plano", bruto)
  const pendencias = verificarCompletude(businessPlanSchema.parse(entrada)).map(({ codigo }) => codigo)
  incompletos.push(JSON.stringify({ nome, entrada, pendencias }))
}
completude("vazio", identificacao)
completude("essencial", essencial)
completude("cheio", completo)
for (const [nome, caminho] of PONTOS) completude(`sem ${nome}`, definir(essencial, caminho, undefined))
completude("resumo só com espaços", definir(essencial, ["sumario", "resumoNegocio"], " \t\u00a0\ufeff "))
completude("investimento em outros", definir(definir(essencial, ["financeiro", "investimentoFixo"], {}), ["financeiro", "investimentoFixo", "outros", "itens"], [{}]))
completude("só serviços", definir(essencial, ["financeiro", "faturamento"], { servicos: [{}] }))
completude("custos zerados", definir(essencial, semCustos, { agua: 0, outros: [] }))
completude("custos em outros", definir(essencial, semCustos, { outros: [{}] }))

// `ler_json` contra o `request.json()` das rotas: corpo em base64, porque nem todo corpo é UTF-8 válido.
const bytes = (texto: string) => Buffer.from(texto, "utf8")
const CORPOS: [string, Buffer][] = [
  ...[
    "", " ", "{", "[1,]", '{"a":1,}', "{a:1}", "'a'", "NaN", '{"taxa": Infinity}', "-Infinity", "undefined", "01", "+1", "1.", ".5", "１", "1 2",
    "{}", "[]", "null", "true", '"x"', "1", "-0", "10.0", "1e2", "9007199254740991", "9007199254740993", "-9007199254740993", "1".repeat(300),
    '{"a":1,"a":2}', '{"a":{"b":1},"a":{}}', '"\\ud800"', '"\\udc00\\ud800"', '"\\ud83d\\ude80"', '"a\nb"', '"a\tb"', '"\u0000"', '"\\x41"',
    " \t\r\n1 \t\r\n", "\u00a01", "1\u000c", "// c\n1", '{"__proto__":1}', "[".repeat(100) + "]".repeat(100),
  ].map((t): [string, Buffer] => [JSON.stringify(t).slice(0, 60), bytes(t)]),
  ["BOM", bytes("\ufeff{}")],
  ["BOM duplo", bytes("\ufeff\ufeff{}")],
  ["BOM triplo", bytes("\ufeff\ufeff\ufeff{}")],
  ["BOM no meio", bytes("[\ufeff]")],
  ["UTF-8 inválido em texto", Buffer.from([0x22, 0xff, 0xc3, 0x22])],
  ["surrogate em bytes", Buffer.from([0x22, 0xed, 0xa0, 0x80, 0x22])],
  ["UTF-16", Buffer.from("\ufeff{}", "utf16le")],
]

const corpos: string[] = []
for (const [nome, corpo] of CORPOS) {
  const r = await new Response(new Uint8Array(corpo)).json().then(
    (saida: unknown) => ({ valido: true, saida }),
    () => ({ valido: false, saida: null }),
  )
  corpos.push(JSON.stringify({ nome, corpo: corpo.toString("base64"), ...r }))
}

const fases = FASES.map(({ titulo, documento = null }, i) => JSON.stringify({ numero: i + 1, titulo, documento, ...SELOS[i] }))

// O tamanho de uma seção dos outros documentos: cada emoji conta como um. Só a repetição, para o arquivo ficar pequeno.
const TEXTOS: [string, unknown, number][] = [
  ["vazio", "", 1], ["só espaços", " ", 40], ["no limite", "a", MAX_TEXTO], ["acima do limite", "a", MAX_TEXTO + 1],
  ["emojis no limite", "🚀", MAX_TEXTO], ["emojis acima do limite", "🚀", MAX_TEXTO + 1], ["espaços acima do limite", " ", MAX_TEXTO + 1],
  ["surrogate solto no limite", "\ud800", MAX_TEXTO], ["nulo", null, 1], ["número", 1, 1], ["lista", ["a"], 1],
]
const textos = TEXTOS.map(([nome, trecho, vezes]) => {
  const { success } = textoSchema.safeParse(typeof trecho === "string" ? trecho.repeat(vezes) : trecho)
  return JSON.stringify({ nome, trecho, vezes, valido: success })
})

// Os limites de um item da Lista de Compras.
const ITEM = { item: "Sensor", quantidade: 1, especificacoes: "", referencia: "" }
const ITENS: [string, Objeto][] = [
  ["mínimo", {}],
  ...[["item", 120], ["especificacoes", 500], ["referencia", 300]].flatMap(([campo, maximo]): [string, Objeto][] =>
    [["vazio", ""], ["só espaços", " \t "], ["no limite", "a".repeat(+maximo)], ["acima do limite", "a".repeat(+maximo + 1)], ["emojis no limite", "🚀".repeat(+maximo)], ["espaços nas pontas", ` ${"a".repeat(+maximo)} `], ["nulo", null], ["número", 1]].map(
      ([nome, valor]) => [`${campo} ${nome}`, { [campo]: valor }],
    ),
  ),
  ...[0, 1, 9999, 10_000, -1, 1.5, "4", null, true].map((valor): [string, Objeto] => [`quantidade ${JSON.stringify(valor)}`, { quantidade: valor }]),
]
const itens = ITENS.map(([nome, mudanca]) => {
  const entrada = { ...ITEM, ...mudanca }
  const { success, data = null } = itemSchema.safeParse(entrada)
  return JSON.stringify({ nome, entrada, valido: success, saida: data })
})

for (const [arquivo, linhas] of [["planos.json", casos], ["json.json", corpos], ["completude.json", incompletos], ["fases.json", fases], ["textos.json", textos], ["lista.json", itens]] as const)
  writeFileSync(new URL(`../backend/tests/paridade/${arquivo}`, import.meta.url), `[\n${linhas.join(",\n")}\n]\n`)
console.log(`${casos.length} casos do plano, ${incompletos.length} de completude e ${corpos.length} corpos, ${fases.length} fases, ${textos.length} textos, ${itens.length} itens da lista`)
