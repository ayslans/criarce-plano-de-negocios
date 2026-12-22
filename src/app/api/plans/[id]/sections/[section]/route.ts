import { comUsuario } from "@/server/auth/com-usuario"
import { idValido, PlanoNaoEncontradoError, repositorioPadrao, schemasSalvaveis, secaoSalvavel } from "@/server/plan-repository"

type Contexto = { params: Promise<{ id: string; section: string }> }

const INVALIDO = Symbol("json-invalido")
const naoEncontrado = (erro: string) => Response.json({ erro }, { status: 404 })

export async function PATCH(request: Request, { params }: Contexto) {
  return comUsuario(request, async (usuarioId) => {
    const { id, section } = await params
    if (!idValido(id)) return naoEncontrado("Plano não encontrado")
    if (!secaoSalvavel(section)) return naoEncontrado("Seção desconhecida")

    // JSON malformado não pode virar `undefined`: os schemas têm prefault e apagariam a seção.
    const dados: unknown = await request.json().catch(() => INVALIDO)
    if (dados === INVALIDO) return Response.json({ issues: [{ message: "JSON inválido" }] }, { status: 400 })
    const validacao = schemasSalvaveis[section].safeParse(dados)
    if (!validacao.success) return Response.json({ issues: validacao.error.issues }, { status: 400 })

    try {
      return Response.json(await repositorioPadrao(usuarioId).salvarSecao(id, section, validacao.data))
    } catch (erro) {
      if (erro instanceof PlanoNaoEncontradoError) return naoEncontrado("Plano não encontrado")
      throw erro
    }
  })
}
