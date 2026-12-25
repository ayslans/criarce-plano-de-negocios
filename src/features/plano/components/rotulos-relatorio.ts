import * as camposMarketing from "@/features/estrategico/campos-marketing"
import * as camposMercado from "@/features/mercado/campos-mercado"

type Rotulavel = { nome?: string; valor?: string; rotulo: string }

const rotulaveis = Object.values({ ...camposMercado, ...camposMarketing })
  .filter(Array.isArray)
  .flat() as Rotulavel[]

/** Rótulos de campo vindos das definições dos formulários, mais as telas que as definem localmente. */
export const ROTULOS_CAMPO: Record<string, string> = {
  ...Object.fromEntries(rotulaveis.filter((r) => r.nome).map((r) => [r.nome, r.rotulo])),
  empresa: "Nome da empresa",
  cliente: "Nome do empreendedor",
  resumoNegocio: "Resumo do negócio",
  dadosEmpresarios: "Dados dos empreendedores",
  setor: "Setor de atividade",
  formaJuridica: "Forma jurídica",
  fontesRecursos: "Fontes de recursos",
  capacidadeMaxima: "Capacidade máxima",
  volumeInicial: "Volume inicial esperado",
  estoquesIniciais: "Estoques iniciais",
  funcoes: "Funções e responsabilidades",
  fluxos: "Fluxos",
  espacoUtil: "Espaço útil",
  disposicaoPostos: "Disposição dos postos de trabalho",
  movimentacao: "Movimentação",
  ambiente: "Ambiente",
  conforto: "Conforto e acessibilidade",
  areasRestritas: "Áreas restritas",
  forcas: "Forças",
  fraquezas: "Fraquezas",
  oportunidades: "Oportunidades",
  ameacas: "Ameaças",
  posicao: "Posição frente à concorrência",
  descricao: "Descrição",
  canais: "Canais de distribuição",
  outrosCanais: "Outros canais",
  fofa: "Análise FOFA",
  marketing: "Marketing",
  necessidades: "Necessidades",
  segmentacao: "Segmentação",
  consumidores: "Consumidores",
  pf: "Pessoa física",
  pj: "Pessoa jurídica",
  fornecedores: "Fornecedores",
  concorrentes: "Concorrentes",
  produto: "Produto",
  preco: "Preço",
  promocao: "Promoção",
  comunicacao: "Comunicação",
  distribuicao: "Distribuição",
  forcaVendas: "Força de vendas",
  layout: "Layout",
}

export const ROTULOS_VALOR: Record<string, string> = Object.fromEntries(
  rotulaveis.filter((r) => r.valor).map((r) => [r.valor, r.rotulo]),
)

/** "formaJuridica" vira "Forma juridica": último recurso quando a chave não tem rótulo. */
export const humanizar = (chave: string) => {
  const texto = chave.replace(/([A-Z])/g, " $1").replace(/_/g, " ").toLowerCase().trim()
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

