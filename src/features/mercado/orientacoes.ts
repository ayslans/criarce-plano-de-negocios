import type { Orientacao } from "@/components/shared/BotaoOrientacao"

/** Chave = nome do quadrante ou seção; título = cabeçalho do cartão na tela. */
export const ORIENTACOES_MERCADO = {
  // Necessidades que o produto atende
  necessidades: {
    finalidade: "Verifica se existe um problema real e se o produto o resolve. Se puder, converse com possíveis clientes antes de responder.",
    itens: [
      { campo: "Necessidades e desejos dos clientes", como: "Descreva o problema do ponto de vista do cliente, sem citar o seu produto.", exemplo: "O produtor não sabe quando irrigar e gasta água e energia a mais" },
      { campo: "Produto ou serviço oferecido", como: "Explique o que é, como funciona e o que está incluído, em palavras simples.", exemplo: "Sensor de solo com aplicativo que avisa a hora de irrigar" },
      { campo: "Ciclo de vida do produto", como: "Pense no mercado desse tipo de produto, não só na sua empresa. Se poucos conhecem, é introdução; se muita gente começou a comprar, é crescimento.", exemplo: "Introdução" },
    ],
  },
  // Segmentação de mercado
  segmentacao: {
    finalidade: "Define o grupo de clientes em que vale concentrar esforço. Evite responder \"todo mundo\": quanto mais claro o grupo, mais fácil vender.",
    itens: [
      { campo: "Segmentação geográfica", como: "Liste bairros, cidades ou regiões onde vai vender primeiro.", exemplo: "Municípios do Baixo Jaguaribe" },
      { campo: "Segmentação demográfica", como: "Informe idade, renda, escolaridade e ocupação do público.", exemplo: "Produtores de 35 a 60 anos, renda de 3 a 8 salários mínimos" },
      { campo: "Segmentação cultural", como: "Cite hábitos, crenças e tradições que influenciam a compra.", exemplo: "Confiam mais na indicação do vizinho do que em anúncio" },
      { campo: "Segmentação psicográfica", como: "Descreva estilo de vida, valores e preocupações.", exemplo: "Preocupados com a conta de água e abertos a tecnologia" },
      { campo: "Segmentação organizacional", como: "Se vender para empresas, diga o porte, o setor e se são atacado ou varejo. Se só vender para pessoas, escreva \"não se aplica\".", exemplo: "Cooperativas com até 100 associados" },
    ],
  },
  // Consumidores pessoa física
  consumidoresPf: {
    finalidade: "Traça o perfil de quem compra para si. Responda pensando no cliente mais comum. Se só vende para empresas, deixe em branco.",
    itens: [
      { campo: "Idade", como: "Informe a faixa que concentra a maioria dos clientes.", exemplo: "35 a 60 anos" },
      { campo: "Perfil familiar", como: "Diga se são solteiros, casados, com filhos, e se a família participa da compra.", exemplo: "Casados; os filhos ajudam com o aplicativo" },
      { campo: "Posição profissional", como: "Informe a ocupação e se é autônomo, empregado ou dono.", exemplo: "Produtor rural por conta própria" },
      { campo: "Poder aquisitivo", como: "Indique a faixa de renda mensal da família.", exemplo: "R$ 4.000 a R$ 10.000" },
      { campo: "Local de residência e trabalho", como: "Diga onde moram e trabalham, e a distância até você.", exemplo: "Zona rural, até 60 km da loja" },
      { campo: "Como se informa", como: "Liste onde o cliente procura informação sobre esse tipo de produto.", exemplo: "Grupos de WhatsApp, rádio e técnico agrícola" },
      { campo: "Onde costuma comprar", como: "Cite as lojas e os canais que usa hoje.", exemplo: "Lojas agropecuárias da cidade" },
      { campo: "Importância da conveniência", como: "Diga se é alta, média ou baixa e por quê.", exemplo: "Alta: quer receber e instalar sem sair da propriedade" },
      { campo: "Benefícios procurados", como: "Liste o que o cliente espera, do mais para o menos importante.", exemplo: "Economizar água, poupar tempo, produzir mais" },
      { campo: "Preços praticados", como: "Informe quanto o cliente paga hoje em produtos parecidos, em lugares diferentes.", exemplo: "R$ 500 a R$ 900 pela internet" },
      { campo: "Estratégias de comunicação", como: "Anote como os concorrentes falam com esse cliente e o que funciona.", exemplo: "Demonstração no campo convence mais do que anúncio" },
      { campo: "Critérios de decisão", como: "Diga o que pesa na escolha, em ordem de importância.", exemplo: "Preço, garantia e indicação" },
      { campo: "Quem decide a compra", como: "Separe quem usa, quem decide, quem paga e quem influencia.", exemplo: "O produtor decide; o técnico influencia" },
      { campo: "Regularidade de compra", como: "Informe de quanto em quanto tempo compra.", exemplo: "Uma vez, com reposição a cada 3 anos" },
      { campo: "Gasto médio", como: "Estime o valor de cada compra: preço vezes quantidade.", exemplo: "3 sensores de R$ 450, R$ 1.350" },
    ],
  },
  // Consumidores pessoa jurídica
  consumidoresPj: {
    finalidade: "Traça o perfil das empresas que compram de você. Se só vende para pessoas, deixe em branco.",
    itens: [
      { campo: "Tamanho da empresa", como: "Informe o porte e o número aproximado de funcionários.", exemplo: "Pequenas, de 10 a 50 funcionários" },
      { campo: "Posição no mercado", como: "Diga se são líderes, médias ou iniciantes, e se estão crescendo.", exemplo: "Revendas regionais em crescimento" },
      { campo: "Situação financeira", como: "Avalie se pagam em dia e se têm recursos para comprar.", exemplo: "Pagam em 30 dias, com baixo atraso" },
      { campo: "Frequência de compra", como: "Informe quantas vezes compram por mês ou por ano.", exemplo: "A cada 2 meses" },
      { campo: "Quem toma a decisão", como: "Cite o cargo de quem decide e quem influencia.", exemplo: "O dono decide; o comprador pesquisa" },
      { campo: "Benefícios procurados", como: "Liste o que a empresa espera de um fornecedor.", exemplo: "Entrega no prazo e margem de revenda" },
      { campo: "Critérios de decisão", como: "Diga o que pesa na escolha, em ordem de importância.", exemplo: "Margem, prazo de pagamento e garantia" },
      { campo: "Suporte técnico", como: "Informe o peso dado a suporte, serviços de apoio e financiamento.", exemplo: "Alto: exigem treinamento da equipe" },
      { campo: "Sazonalidade e gasto médio", como: "Diga em que meses compram mais e quanto gastam por pedido.", exemplo: "Mais compras de junho a dezembro, R$ 5.000 por pedido" },
      { campo: "Canal de atendimento", como: "Informe como preferem ser atendidas.", exemplo: "WhatsApp e visita mensal" },
    ],
  },
  // Fornecedores
  fornecedores: {
    finalidade: "Garante que você sabe de quem comprar e em que condições. Adicione um fornecedor para cada produto ou insumo importante.",
    itens: [
      { campo: "Produto ou insumo", como: "Escreva um item por cadastro.", exemplo: "Placa eletrônica" },
      { campo: "Fornecedores", como: "Cite pelo menos dois, com a cidade. Ter alternativa protege o negócio.", exemplo: "Fornecedor A (Fortaleza) e Fornecedor B (São Paulo)" },
      { campo: "Periodicidade de compra", como: "Diga de quanto em quanto tempo vai comprar.", exemplo: "Mensal" },
      { campo: "Volumes mínimos", como: "Informe a menor quantidade que o fornecedor aceita vender.", exemplo: "50 unidades" },
      { campo: "Condições de pagamento e entrega", como: "Anote prazo de pagamento, prazo de entrega e quem paga o frete.", exemplo: "30 dias no boleto, entrega em 10 dias, frete por nossa conta" },
      { campo: "Outras informações", como: "Registre o que pode pesar na escolha, como garantia e importação.", exemplo: "Produto importado, pode atrasar" },
    ],
  },
  // Concorrentes
  concorrentes: {
    finalidade: "Compara o seu negócio com quem disputa os mesmos clientes. Pesquise preços, visite e leia avaliações. Adicione pelo menos três.",
    itens: [
      { campo: "Nome do concorrente", como: "Escreva o nome da empresa ou da marca.", exemplo: "Irriga Fácil" },
      { campo: "Tipo de concorrente", como: "Direto vende algo parecido. Indireto resolve o mesmo problema de outra forma.", exemplo: "Um temporizador de irrigação é indireto" },
      { campo: "Produtos e serviços", como: "Liste o que ele vende, com o preço se souber.", exemplo: "Sensor com fio, R$ 600" },
      { campo: "Pontos fortes", como: "Diga por que os clientes compram dele.", exemplo: "Marca conhecida e entrega rápida" },
      { campo: "Pontos fracos", como: "Diga do que os clientes reclamam. É aqui que você pode se destacar.", exemplo: "Instalação difícil e suporte lento" },
    ],
  },
} satisfies Record<string, Orientacao>
