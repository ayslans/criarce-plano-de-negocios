// Leva à API as seções que a IA atende. Determinístico: o CI regera e compara.
import { writeFileSync } from "node:fs"
import { BLOCOS, VERSAO_CONSENTIMENTO } from "@/features/assistente/blocos"

const catalogo = { versaoConsentimento: VERSAO_CONSENTIMENTO, blocos: BLOCOS }
writeFileSync(new URL("../backend/src/criarce/ia/catalogo.json", import.meta.url), `${JSON.stringify(catalogo, null, 2)}\n`)
