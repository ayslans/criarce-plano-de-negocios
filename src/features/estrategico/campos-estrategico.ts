import type { CampoDef } from "@/components/shared/CampoFormulario"

export const CAMPOS_SUMARIO: readonly CampoDef[] = [
  {
    nome: "resumoNegocio",
    rotulo: "Resumo do negócio (obrigatório)",
    ajuda: "Conte em poucas linhas o que o negócio oferece, para quem e por que ele vale a pena.",
    tipo: "area",
  },
  {
    nome: "dadosEmpresarios",
    rotulo: "Dados dos empreendedores",
    ajuda: "Nome, formação, experiência e o papel de cada sócio no negócio.",
    tipo: "area",
  },
  { nome: "setor", rotulo: "Setor de atividade", ajuda: "Comércio, indústria, serviços ou agropecuária, e o ramo específico." },
  { nome: "formaJuridica", rotulo: "Forma jurídica", ajuda: "Por exemplo MEI, Sociedade Limitada ou Empresário Individual." },
  {
    nome: "fontesRecursos",
    rotulo: "Fontes de recursos",
    ajuda: "De onde virá o dinheiro para abrir o negócio: recursos próprios, sócios ou financiamento.",
    tipo: "area",
  },
]

export const CAMPOS_PROCESSO: readonly CampoDef[] = [
  { nome: "capacidadeMaxima", rotulo: "Capacidade máxima de produção ou atendimento", ajuda: "Quanto o negócio consegue entregar por dia ou por mês com a estrutura planejada.", tipo: "area" },
  { nome: "volumeInicial", rotulo: "Volume inicial esperado", ajuda: "Quanto você pretende entregar nos primeiros meses, em relação à capacidade máxima.", tipo: "area" },
  { nome: "estoquesIniciais", rotulo: "Estoques iniciais", ajuda: "Quais materiais e produtos precisam estar disponíveis na abertura e em que quantidade.", tipo: "area" },
  { nome: "funcoes", rotulo: "Funções e responsabilidades", ajuda: "Quem faz o quê no dia a dia: atendimento, produção, compras, finanças e entrega.", tipo: "area" },
]

export const CAMPOS_LAYOUT: readonly CampoDef[] = [
  { nome: "fluxos", rotulo: "Fluxos de pessoas, materiais e produtos", ajuda: "Descreva o caminho percorrido, da entrada de insumos até a entrega ao cliente.", tipo: "area" },
  { nome: "espacoUtil", rotulo: "Espaço útil", ajuda: "Área disponível e como ela será aproveitada.", tipo: "area" },
  { nome: "disposicaoPostos", rotulo: "Disposição dos postos de trabalho", ajuda: "Onde cada atividade acontece e como os postos se relacionam.", tipo: "area" },
  { nome: "movimentacao", rotulo: "Movimentação de pessoas e materiais", ajuda: "Como equipe, clientes e mercadorias circulam sem atrapalhar uns aos outros.", tipo: "area" },
  { nome: "ambiente", rotulo: "Ambiente", ajuda: "Iluminação, ventilação, ruído e demais condições do local.", tipo: "area" },
  { nome: "conforto", rotulo: "Conforto e acessibilidade", ajuda: "O que torna o espaço agradável e acessível para equipe e clientes.", tipo: "area" },
  { nome: "areasRestritas", rotulo: "Áreas restritas", ajuda: "Espaços de acesso limitado, como estoque, caixa ou áreas técnicas.", tipo: "area" },
]

export const QUADRANTES_FOFA = [
  { nome: "forcas", titulo: "Forças", ajuda: "O que o seu negócio faz melhor do que os concorrentes. Pense em equipe, localização, preço e relacionamento." },
  { nome: "fraquezas", titulo: "Fraquezas", ajuda: "O que ainda precisa melhorar dentro do negócio, como recursos, experiência ou processos." },
  { nome: "oportunidades", titulo: "Oportunidades", ajuda: "Fatores externos favoráveis: tendências de consumo, mudanças no mercado ou parcerias possíveis." },
  { nome: "ameacas", titulo: "Ameaças", ajuda: "Fatores externos que podem atrapalhar, como novos concorrentes, regras e mudanças na economia." },
] as const
