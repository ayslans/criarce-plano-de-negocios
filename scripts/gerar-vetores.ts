// Vetores que o backend em Python precisa reproduzir ou abrir. `--conferir` compara o arquivo versionado com o código atual.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { planoPadrao } from "@/features/plano/schema"
import { hashCodigo } from "@/server/auth/codigos"
import { cifrar, decifrar, hashToken } from "@/server/auth/cripto"
import { hashSenha, senhaConfere, senhaSchema } from "@/server/auth/senhas"
import { canonicalizar, hashEntidade, hashRequisicao } from "@/server/seguranca/canonico"
import { accountHash, derivarChaves, impressaoDaChave, naturalKeyHash } from "@/server/seguranca/chaves"
import { abrir, abrirJson, selar, selarJson } from "@/server/seguranca/envelope"

const ARQUIVO = new URL("../backend/tests/vetores/typescript.json", import.meta.url)
const MESTRA = "ab".repeat(32)

const CANONICOS = [
  { nome: "  Ação\u00a0 boa  " }, { nome: "Ac\u0327a\u0303o" }, { b: 1, a: [true, null, "x"] },
  { n: 0.1 + 0.2 }, { n: -0 }, { n: 2 ** -11 }, { n: 1e21 }, { n: 1234567.891 },
  { trace_id: "x", sent_at: 1, valor: 2, dentro: { trace_id: "fica" } }, { ausente: undefined, z: "\ufeff t \u2028" },
  // Onde Python e JavaScript divergem: ordem UTF-16, conjunto de espaços, escapes e números nos extremos.
  { "\uffff": 1, "😀": 2, "é": 3, z: 4 }, { t: " Ação\u2003 😀\u3000" }, { t: "a\u001cb\u0085c\u180ed" },
  { t: "\"\\\b\u0001\u007f\ud800" }, { n: [9.999e20, -1e-20, -1.5e300, 123456789012345.67, 42] },
]

const chaves = derivarChaves(Buffer.from(MESTRA, "hex"))
const padrao = planoPadrao("Ação empreendedora 🚀")
const plano = {
  ...padrao,
  // O padrão é o dia atual, e o arquivo versionado não pode depender dele.
  financeiro: { ...padrao.financeiro, dataInicio: "2026-12-22" },
  id: "00000000-0000-4000-8000-000000000001",
  criadoEm: "2026-01-02T03:04:05.006Z",
  atualizadoEm: "2026-01-02T03:04:05.006Z",
}
const texto = "Orçamento à vista 🌵"
const senha = senhaSchema.parse(" Se\u0302nha ﬁrme, ac\u0327a\u0303o 🔑 ")

async function gerar() {
  return {
    mestra: MESTRA,
    chaves: { hash: chaves.hash.toString("hex"), cifra: chaves.cifra.toString("hex") },
    impressao: impressaoDaChave(chaves),
    conta: { sujeito: "usuário-1", hash: accountHash(chaves, "usuário-1") },
    chaveNatural: { tipo: "plano", chave: "ação 🚀", hash: naturalKeyHash(chaves, "plano", "ação 🚀") },
    token: { token: "token-fictício 🔐", hash: hashToken("token-fictício 🔐") },
    codigo: {
      email: "joão@exemplo.com",
      codigo: "004217",
      segredo: "segredo-fictício",
      hash: hashCodigo("joão@exemplo.com", "004217", "segredo-fictício"),
    },
    canonicos: CANONICOS.map((entrada) => ({ entrada, saida: canonicalizar(entrada) })),
    requisicao: { operacao: "plano.salvar", conteudo: plano, hash: hashRequisicao(chaves.hash, "plano.salvar", plano) },
    entidade: { tipo: "plano", conteudo: plano, hash: hashEntidade(chaves.hash, "plano", plano) },
    // `selado` muda a cada geração (IV e sal aleatórios): é conferido abrindo.
    envelope: { contexto: "nota|ção", texto, selado: selar(Buffer.from(texto), chaves.cifra, "nota|ção").toString("base64") },
    envelopeJson: { contexto: "plano|1", valor: plano, selado: selarJson(plano, chaves.cifra, "plano|1").toString("base64") },
    tokenCifrado: { texto, selado: cifrar(texto, chaves.cifra) },
    senha: { senha, selado: await hashSenha(senha) },
  }
}

const fixos = (vetores: unknown): unknown => JSON.parse(JSON.stringify(vetores, (nome, valor) => (nome === "selado" ? undefined : valor)))

const novos = await gerar()
if (!process.argv.includes("--conferir")) writeFileSync(ARQUIVO, `${JSON.stringify(novos, null, 2)}\n`)
else {
  const gravados = JSON.parse(readFileSync(ARQUIVO, "utf8")) as typeof novos
  assert.deepStrictEqual(fixos(gravados), fixos(novos))
  const { envelope, envelopeJson, tokenCifrado } = gravados
  assert.equal(abrir(Buffer.from(envelope.selado, "base64"), chaves.cifra, envelope.contexto).toString("utf8"), envelope.texto)
  assert.deepStrictEqual(abrirJson(Buffer.from(envelopeJson.selado, "base64"), chaves.cifra, envelopeJson.contexto), envelopeJson.valor)
  assert.equal(decifrar(tokenCifrado.selado, chaves.cifra), tokenCifrado.texto)
  assert.ok(await senhaConfere(gravados.senha.senha, gravados.senha.selado))
  console.log("Vetores conferidos")
}
