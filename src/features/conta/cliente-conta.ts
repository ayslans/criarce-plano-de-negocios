import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"

export type TipoConta = "startup" | "mentor" | "criarce"
export type Conta = { tipo: TipoConta; nome: string | null; ativo: boolean }

const URL_CONTA = "/api/conta"

export const DESTINOS: Record<TipoConta, string> = { startup: "/jornada", mentor: "/mentor", criarce: "/administracao" }

export const lerConta = async () => lerResposta<Conta>(URL_CONTA, await fetchApi(URL_CONTA))

/** Devolve se a sessão terminou. */
export const pedirSaida = () => fetch("/auth/logout", { method: "POST" }).then((r) => r.ok, () => false)

/** Depois do login, de página inteira: o Next pode ter guardado o redirecionamento do proxy para a entrada. */
export async function irParaDestino(): Promise<void> {
  const destino = await lerConta().then(
    ({ tipo }) => DESTINOS[tipo],
    () => DESTINOS.startup,
  )
  window.location.assign(destino)
}
