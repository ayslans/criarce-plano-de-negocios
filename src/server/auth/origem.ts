const METODOS_SEGUROS = new Set(["GET", "HEAD", "OPTIONS"])

// O SameSite=Lax barra outros sites, mas não um subdomínio irmão. Toda escrita precisa vir da origem do app:
// os navegadores sempre mandam Origin em POST, PATCH e DELETE, então a ausência também é recusada.
export function origemPermitida(request: Request, appUrl: string): boolean {
  return METODOS_SEGUROS.has(request.method) || request.headers.get("origin") === new URL(appUrl).origin
}

export const origemRecusada = () => Response.json({ erro: "Origem não permitida." }, { status: 403 })
