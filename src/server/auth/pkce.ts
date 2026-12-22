import { createHash, randomBytes } from "node:crypto"

export function gerarState(): string {
  return randomBytes(32).toString("hex")
}

export function desafioDe(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url")
}

export function gerarPkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url")
  return { verifier, challenge: desafioDe(verifier) }
}
