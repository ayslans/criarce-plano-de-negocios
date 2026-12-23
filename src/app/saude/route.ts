// Healthcheck do container: diz só que o Next.js responde, sem consultar a API nem o banco.
export const GET = () => Response.json({ ok: true })
