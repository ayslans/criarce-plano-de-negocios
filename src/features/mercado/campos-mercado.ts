import type { CampoDef, OpcaoCampo } from "@/components/shared/CampoFormulario"

const area = (nome: string, rotulo: string, ajuda: string): CampoDef => ({ nome, rotulo, ajuda, tipo: "area" })

export const CICLOS_VIDA: readonly OpcaoCampo[] = [
  { valor: "INTRODUCAO", rotulo: "Introdução: o produto está sendo conhecido, com vendas lentas e margens altas" },
  { valor: "CRESCIMENTO", rotulo: "Crescimento: o consumo se populariza e as vendas aumentam bastante" },
  { valor: "MATURIDADE", rotulo: "Maturidade: as vendas se estabilizam e o foco é manter a marca e reduzir custos" },
  { valor: "DECLINIO", rotulo: "Declínio: vendas e lucros diminuem e o produto precisa ser recriado" },
]

export const TIPOS_CONCORRENTE: readonly OpcaoCampo[] = [
  { valor: "DIRETO", rotulo: "Direto" },
  { valor: "INDIRETO", rotulo: "Indireto" },
]

export const CAMPOS_NECESSIDADES: readonly CampoDef[] = [
  area("necessidadesClientes", "Necessidades e desejos dos clientes", "Que problema ou vontade do cliente o seu negócio resolve."),
  area("descricaoProdutoServico", "Produto ou serviço oferecido", "Descreva com clareza o que você vai vender."),
  { nome: "cicloVida", rotulo: "Ciclo de vida do produto", ajuda: "Escolha o estágio em que o seu produto está no mercado.", tipo: "selecao", opcoes: CICLOS_VIDA },
]

export const CAMPOS_SEGMENTACAO: readonly CampoDef[] = [
  area("geografica", "Segmentação geográfica", "Regiões, bairros ou cidades onde estão os seus clientes."),
  area("demografica", "Segmentação demográfica", "Idade, renda, escolaridade, ocupação e outros dados do público."),
  area("cultural", "Segmentação cultural", "Hábitos, costumes e tradições que influenciam a compra."),
  area("psicografica", "Segmentação psicográfica", "Estilo de vida, valores e interesses do cliente."),
  area("organizacional", "Segmentação organizacional", "Para vendas a empresas: porte, setor e perfil de quem compra."),
]

export const CAMPOS_CONSUMIDORES_PF: readonly CampoDef[] = [
  area("idade", "Idade", "Faixa etária predominante."),
  area("perfilFamiliar", "Perfil familiar", "Estado civil, filhos e composição da família."),
  area("posicaoProfissional", "Posição profissional", "Ocupação e nível de atuação dos clientes."),
  area("poderAquisitivo", "Poder aquisitivo", "Renda e capacidade de compra."),
  area("localResidenciaTrabalho", "Local de residência e trabalho", "Onde moram e onde trabalham."),
  area("comoSeInforma", "Como se informa", "Meios pelos quais o cliente conhece produtos e serviços."),
  area("localCompra", "Onde costuma comprar", "Locais e canais preferidos."),
  area("importanciaConveniencia", "Importância da conveniência", "Quanto a praticidade pesa na decisão."),
  area("beneficiosProcurados", "Benefícios procurados", "O que o cliente espera ganhar com a compra."),
  area("precosPraticados", "Preços praticados", "Faixa de preços que o cliente costuma pagar."),
  area("estrategiasComunicacao", "Estratégias de comunicação", "Mensagens e meios que mais atraem esse público."),
  area("criteriosDecisao", "Critérios de decisão", "O que define a escolha: preço, marca, prazo ou atendimento."),
  area("quemDecide", "Quem decide a compra", "Quem escolhe, quem paga e quem influencia."),
  area("regularidadeCompra", "Regularidade de compra", "Frequência com que o cliente volta a comprar."),
  area("gastoMedio", "Gasto médio", "Valor médio que o cliente gasta em cada compra."),
]

export const CAMPOS_CONSUMIDORES_PJ: readonly CampoDef[] = [
  area("tamanhoEmpresa", "Tamanho da empresa", "Porte e número de colaboradores dos clientes."),
  area("posicaoMercado", "Posição no mercado", "Como esses clientes se posicionam no setor."),
  area("situacaoFinanceira", "Situação financeira", "Capacidade de pagamento e regularidade."),
  area("frequenciaCompra", "Frequência de compra", "Com que regularidade compram."),
  area("tomadorDecisao", "Quem toma a decisão", "Cargo ou área responsável pela compra."),
  area("beneficiosProcurados", "Benefícios procurados", "O que a empresa espera do fornecedor."),
  area("criteriosDecisao", "Critérios de decisão", "Preço, prazo, qualidade, relacionamento ou outros."),
  area("suporteTecnico", "Suporte técnico", "Que acompanhamento o cliente espera depois da venda."),
  area("sazonalidadeGastoMedio", "Sazonalidade e gasto médio", "Períodos de maior compra e valor médio gasto."),
  area("canalAtendimento", "Canal de atendimento", "Como o cliente prefere ser atendido."),
]

export const CAMPOS_FORNECEDOR: readonly CampoDef[] = [
  { nome: "produtoInsumo", rotulo: "Produto ou insumo", ajuda: "O que você precisa comprar." },
  { nome: "fornecedores", rotulo: "Fornecedores", ajuda: "Quem pode fornecer e onde estão." },
  { nome: "periodicidadeCompra", rotulo: "Periodicidade de compra", ajuda: "Com que frequência a compra será feita." },
  { nome: "volumesMinimos", rotulo: "Volumes mínimos", ajuda: "Quantidade mínima exigida por pedido." },
  { nome: "condicoesPagamentoEntrega", rotulo: "Condições de pagamento e entrega", ajuda: "Prazos, frete e formas de pagamento." },
  { nome: "outras", rotulo: "Outras informações", ajuda: "Qualquer detalhe relevante sobre o fornecimento." },
]

export const CAMPOS_CONCORRENTE: readonly CampoDef[] = [
  { nome: "tipo", rotulo: "Tipo de concorrente", ajuda: "Direto vende o mesmo que você. Indireto atende a mesma necessidade de outra forma.", tipo: "selecao", opcoes: TIPOS_CONCORRENTE, semOpcaoVazia: true },
  { nome: "produtosServicos", rotulo: "Produtos e serviços", ajuda: "O que esse concorrente oferece." },
  { nome: "pontosFortes", rotulo: "Pontos fortes", ajuda: "No que ele se destaca." },
  { nome: "pontosFracos", rotulo: "Pontos fracos", ajuda: "Onde você pode fazer melhor." },
]
