import { hostname } from "node:os"

export const dynamic = "force-dynamic"

export const GET = () => Response.json({ ok: true, instancia: hostname() }, { headers: { "Cache-Control": "no-store" } })
