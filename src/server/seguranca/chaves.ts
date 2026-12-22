import { createHmac, randomBytes, randomUUID } from "node:crypto"
import { closeSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { ErroOperacional } from "@/server/erro-operacional"

export type Chaves = { hash: Buffer; cifra: Buffer }
type Segredo = "mestra" | "senha-app"

// Os caminhos abaixo ficam fora do rastreio do build: ele copiaria o projeto inteiro, com as chaves, para a imagem.
export const dirChaves = () => process.env.CHAVES_DIR ?? "data/chaves"

const hmac = (chave: Buffer, entrada: string) => createHmac("sha256", chave).update(entrada).digest()
const codigo = (erro: unknown) => (erro as NodeJS.ErrnoException).code

function ler(dir: string, nome: Segredo): string | null {
  try {
    const conteudo = readFileSync(join(/*turbopackIgnore: true*/ dir, nome), "utf8").trim()
    if (!/^[0-9a-f]{64}$/.test(conteudo)) throw new ErroOperacional(`Arquivo de chave inválido: ${nome}`)
    return conteudo
  } catch (erro) {
    if (codigo(erro) === "ENOENT") return null
    throw erro
  }
}

export function lerMestra(dir: string): Buffer | null {
  const conteudo = ler(dir, "mestra")
  return conteudo ? Buffer.from(conteudo, "hex") : null
}

export const lerSenhaDoApp = (dir: string) => ler(dir, "senha-app")

// O Windows e alguns volumes não sincronizam pastas.
const SEM_SUPORTE = ["EISDIR", "EPERM", "EACCES", "EINVAL", "ENOTSUP", "EROFS"]

// Sem isto, uma queda de energia pode levar o nome do arquivo, mesmo com o conteúdo já no disco.
function sincronizarPasta(pasta: string) {
  let aberta: number | undefined
  try {
    aberta = openSync(/*turbopackIgnore: true*/ pasta, "r")
    fsyncSync(aberta)
  } catch (erro) {
    if (!SEM_SUPORTE.includes(codigo(erro) ?? "")) throw erro
  } finally {
    if (aberta !== undefined) closeSync(aberta)
  }
}

// `mkdirSync` pode ter criado vários níveis, e cada nome novo está gravado na pasta acima dele.
function sincronizarCaminho(pasta: string) {
  sincronizarPasta(pasta)
  if (dirname(pasta) !== pasta) sincronizarCaminho(dirname(pasta))
}

// Ao voltar, o segredo já está no disco: o que for cifrado com ele nunca existe sem ele.
export function criarSegredo(dir: string, nome: Segredo): string {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const temporario = join(/*turbopackIgnore: true*/ dir, `.${nome}.${randomUUID()}`)
  try {
    writeFileSync(temporario, randomBytes(32).toString("hex"), { mode: 0o600, flush: true })
    // O link só cria o nome final já com o conteúdo completo, e nunca sobrescreve.
    linkSync(temporario, join(/*turbopackIgnore: true*/ dir, nome))
  } catch (erro) {
    if (codigo(erro) !== "EEXIST") throw erro
  } finally {
    rmSync(temporario, { force: true })
  }
  sincronizarCaminho(dir)
  const conteudo = ler(dir, nome)
  if (!conteudo) throw new ErroOperacional(`Arquivo de chave ausente: ${nome}`)
  return conteudo
}

export const derivarChaves = (mestra: Buffer): Chaves => ({
  hash: hmac(mestra, "criarce|hash|v1"),
  cifra: hmac(mestra, "criarce|cifra|v1"),
})

const assinar = (chaves: Chaves, entrada: string) => hmac(chaves.hash, entrada).toString("hex")

export const impressaoDaChave = (chaves: Chaves) => assinar(chaves, "v1|impressao")
export const accountHash = (chaves: Chaves, sujeito: string) => assinar(chaves, `v1|conta|${sujeito}`)
export const naturalKeyHash = (chaves: Chaves, tipo: string, chave: string) => assinar(chaves, `v1|${tipo}|${chave}`)
