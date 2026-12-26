// Leva à API as seções que a IA atende. Determinístico: o CI regera e compara.
import { writeFileSync } from "node:fs"
import { BLOCOS, camposDoDocumento, VERSAO_CONSENTIMENTO } from "@/features/assistente/blocos"
import { SECOES } from "@/features/documentos/secoes"

const documentos = Object.fromEntries(
  Object.entries(SECOES).map(([tipo, secoes]) => [
    tipo,
    Object.fromEntries(
      secoes.map((secao) => [secao.campo, { secao: secao.campo, titulo: secao.titulo, finalidade: secao.orientacao.finalidade, campos: camposDoDocumento(secao) }]),
    ),
  ]),
)

const catalogo = { versaoConsentimento: VERSAO_CONSENTIMENTO, blocos: BLOCOS, documentos }
writeFileSync(new URL("../backend/src/criarce/ia/catalogo.json", import.meta.url), `${JSON.stringify(catalogo, null, 2)}\n`)
