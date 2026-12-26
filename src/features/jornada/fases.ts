import { Lightbulb, RocketLaunch, type Icon } from "@phosphor-icons/react"
import type { Trilha } from "@/features/jornada/tipos"

type Escolha = { nome: string; etiqueta: string; Icone: Icon; descricao: string; itens: readonly string[]; acao: string }

export const TRILHAS: Record<Trilha, Escolha> = {
  ideacao: {
    nome: "Ideação e Desenvolvimento",
    etiqueta: "Ideia ou protótipo",
    Icone: Lightbulb,
    descricao: "Tirar a ideia do papel, validar hipóteses e construir o protótipo inicial.",
    itens: ["Ideia, rascunho ou protótipo em testes", "Ainda sem clientes pagantes", "Foco em validar o problema e a solução"],
    acao: "Seguir em Ideação",
  },
  tracao: {
    nome: "Operação e Tração",
    etiqueta: "Clientes e receita",
    Icone: RocketLaunch,
    descricao: "Ampliar um produto ou serviço que já está no mercado.",
    itens: ["Solução lançada e em uso", "Faturamento ativo ou recorrente", "Foco em escala e expansão comercial"],
    acao: "Seguir em Tração",
  },
}

/** `documento`: o que conclui a fase ao ser aceito. Nas demais, quem registra é a equipe do CriarCE. */
type Fase = { titulo: string; resumo: string; verificacao?: string; documento?: "plano" | "requisitos"; plano?: { rotulo: string; slug: string } }

export const FASES: readonly Fase[] = [
  { titulo: "Desenvolvimento de Hardware", resumo: "Visão prática do caminho, da concepção à fabricação." },
  { titulo: "Descoberta do problema e do cliente", resumo: "Definir o problema real e quem convive com ele.", documento: "plano", plano: { rotulo: "Preencher Mercado", slug: "mercado" } },
  { titulo: "Business Model Canvas", resumo: "Organizar o modelo de negócio em um único quadro.", plano: { rotulo: "Preencher Sumário e Marketing", slug: "sumario" } },
  { titulo: "Pesquisa e Benchmark", resumo: "Conhecer o mercado e comparar soluções.", plano: { rotulo: "Preencher Mercado e FOFA", slug: "fofa" } },
  { titulo: "Levantamento de Requisitos", resumo: "Registrar o que o produto precisa fazer.", documento: "requisitos" },
  { titulo: "Prova de Conceito", resumo: "Construir o protótipo que confirma a viabilidade técnica.", verificacao: "Com verificação" },
  { titulo: "Design de Case e Mecânico", resumo: "Desenvolver a forma física e as peças do produto.", verificacao: "Com verificação" },
  { titulo: "Produto Mínimo Viável", resumo: "Validar a proposta de valor com quem vai usar.", verificacao: "Com validação" },
  { titulo: "Propriedade Intelectual", resumo: "Proteger as inovações desenvolvidas." },
  { titulo: "Retorno, fabricação e lançamento", resumo: "Planejar viabilidade, montagem e entrada no mercado.", plano: { rotulo: "Preencher Operacional e Financeiro", slug: "operacional" } },
  { titulo: "DemoDay", resumo: "Apresentar o produto à sociedade e a investidores.", plano: { rotulo: "Ver Relatório", slug: "relatorio" } },
]
