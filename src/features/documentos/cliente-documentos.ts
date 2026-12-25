import type { Documentos } from "@/features/documentos/tipos"
import { lerResposta } from "@/features/plano/cliente-planos"
import { fetchApi } from "@/lib/api"

const URL_DOCUMENTOS = "/api/documentos"

export const lerDocumentos = async () => lerResposta<Documentos>(URL_DOCUMENTOS, await fetchApi(URL_DOCUMENTOS))
