import { comUsuario } from "@/server/auth/com-usuario"
import { idValido, PlanoNaoEncontradoError, repositorioPadrao, schemasSalvaveis, secaoSalvavel } from "@/server/plan-repository"
import { lerChaveIdempotencia } from "@/server/respostas-api"

type Contexto = { params: Promise<{ id: string; section: string }> }

const INVALIDO = Symbol("json-invalido")
const naoEncontrado = (erro: string) => Response.json({ erro }, { status: 404 })

export async function PATCH(request: Request, { params }: Contexto) {
  return comUsuario(request, async (acesso) => {
    const chave = lerChaveIdempotencia(request)
    if (chave instanceof Response) return chave
    const { id, section } = await params
    if (!idValido(id)) return naoEncontrado("Plano não encontrado")
    if (!secaoSalvavel(section)) return naoEncontrado("Seção desconhecida")

    const repo = repositorioPadrao(acesso)
    const recusarCorpo = async (issues: unknown[]) => {
      await repo.recusar("plano.salvar_secao", "corpo_invalido", chave)
      return Response.json({ issues }, { status: 400 })
    }

    // JSON malformado não pode virar `undefined`: os schemas têm prefault e apagariam a seção.
    const dados: unknown = await request.json().catch(() => INVALIDO)
    if (dados === INVALIDO) return recusarCorpo([{ message: "JSON inválido" }])
    const validacao = schemasSalvaveis[section].safeParse(dados)
    if (!validacao.success) return recusarCorpo(validacao.error.issues)

    try {
      return Response.json(await repo.salvarSecao(id, section, validacao.data, chave))
    } catch (erro) {
      if (erro instanceof PlanoNaoEncontradoError) return naoEncontrado("Plano não encontrado")
      throw erro
    }
  })
}
