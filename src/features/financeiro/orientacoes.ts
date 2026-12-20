import type { ItemOrientacao, Orientacao } from "@/components/shared/BotaoOrientacao"

const ITENS_FINANCIAMENTO_EXTRA = [
  { campo: "Valor financiado", como: "Quanto vai pedir emprestado, sem juros." },
  { campo: "Prazo (meses)", como: "Total de meses até quitar." },
  { campo: "Juros ao mês", como: "Taxa mensal da proposta." },
  { campo: "Tarifas", como: "Soma das tarifas do contrato, em reais." },
] as const satisfies readonly ItemOrientacao[]

/** Chave = nome da seção; título = cabeçalho do cartão na tela. */
export const ORIENTACOES_FINANCEIRO = {
  // Construções e reformas
  construcoes: {
    finalidade: "Soma o que será gasto para construir ou reformar o espaço antes de abrir. Se não houver obra, deixe sem itens.",
    itens: [
      { campo: "Depreciação anual", como: "Quanto o bem perde de valor por ano. Mantenha os 4% sugeridos, salvo orientação do contador.", exemplo: "4" },
      { campo: "Descrição", como: "Diga qual é a obra. Há uma linha só: se houver várias, some tudo.", exemplo: "Reforma da sala" },
      { campo: "Valor", como: "Informe o total com material e mão de obra, de preferência a partir de um orçamento.", exemplo: "R$ 8.000" },
    ],
  },
  // Máquinas
  maquinas: {
    finalidade: "Soma as máquinas e os equipamentos usados para produzir ou atender.",
    itens: [
      { campo: "Depreciação anual", como: "Quanto os bens perdem de valor por ano. Mantenha os 10% sugeridos, salvo orientação do contador.", exemplo: "10" },
      { campo: "Descrição", como: "Uma linha por máquina. Se forem iguais, escreva a quantidade.", exemplo: "2 estações de solda" },
      { campo: "Valor", como: "Informe o valor total da linha, com frete e instalação. Só inclua o que ainda vai comprar ou trazer para a empresa.", exemplo: "R$ 1.600" },
    ],
  },
  // Móveis e utensílios
  moveis: {
    finalidade: "Soma mesas, cadeiras, bancadas, prateleiras e utensílios.",
    itens: [
      { campo: "Depreciação anual", como: "Quanto os bens perdem de valor por ano. Mantenha os 10% sugeridos, salvo orientação do contador.", exemplo: "10" },
      { campo: "Descrição", como: "Uma linha por tipo de móvel, com a quantidade.", exemplo: "3 bancadas" },
      { campo: "Valor", como: "Informe o valor total da linha, não o de cada unidade.", exemplo: "R$ 2.400" },
    ],
  },
  // Computadores
  computadores: {
    finalidade: "Soma computadores, impressoras, celulares e outros equipamentos de informática.",
    itens: [
      { campo: "Depreciação anual", como: "Equipamentos de informática perdem valor mais rápido. Mantenha os 20% sugeridos, salvo orientação do contador.", exemplo: "20" },
      { campo: "Descrição", como: "Uma linha por tipo de equipamento, com a quantidade.", exemplo: "2 notebooks" },
      { campo: "Valor", como: "Informe o valor total da linha.", exemplo: "R$ 7.000" },
    ],
  },
  // Taxa de franquia
  taxaFranquia: {
    finalidade: "Registra a taxa paga para abrir uma unidade franqueada. Se o negócio não é franquia, deixe sem itens.",
    itens: [
      { campo: "Depreciação anual", como: "Deixe 0, salvo orientação do contador.", exemplo: "0" },
      { campo: "Descrição", como: "Escreva o nome da franquia." },
      { campo: "Valor", como: "Informe a taxa inicial do contrato. Cobranças mensais, como royalties, entram em Custos." },
    ],
  },
  // Veículos
  veiculos: {
    finalidade: "Soma os veículos comprados para o negócio. Combustível e manutenção entram em Custos.",
    itens: [
      { campo: "Depreciação anual", como: "Quanto o veículo perde de valor por ano. Mantenha os 20% sugeridos, salvo orientação do contador.", exemplo: "20" },
      { campo: "Descrição", como: "Informe o modelo e o ano.", exemplo: "Moto 160 cc usada" },
      { campo: "Valor", como: "Informe o preço total de compra, mesmo que financie uma parte.", exemplo: "R$ 12.000" },
    ],
  },
  // Outros investimentos
  outrosInvestimentos: {
    finalidade: "Reúne gastos para abrir que não cabem nos grupos anteriores, como registro de marca, certificações e desenvolvimento de software.",
    itens: [
      { campo: "Descrição", como: "Uma linha por gasto.", exemplo: "Certificação do sensor" },
      { campo: "Valor", como: "Informe o total pago uma única vez. Gasto que se repete todo mês entra em Custos.", exemplo: "R$ 15.000" },
      { campo: "Depreciação anual", como: "Informe a perda de valor por ano se for um bem. Para registros e taxas, deixe 0.", exemplo: "0" },
    ],
  },
  // Prazos e estoques
  prazosEstoques: {
    finalidade: "Calcula o capital de giro, o dinheiro necessário para funcionar enquanto os clientes ainda não pagaram.",
    itens: [
      { campo: "Vendas a prazo (% das vendas)", como: "De cada 100 reais vendidos, quantos você não recebe na hora? Inclua vendas no crédito.", exemplo: "40" },
      { campo: "Prazo médio de recebimento (dias)", como: "Em quantos dias, em média, essas vendas a prazo são recebidas.", exemplo: "60 (três parcelas, em 30, 60 e 90 dias)" },
      { campo: "Compras a prazo (% das compras)", como: "De cada 100 reais comprados, quantos você paga depois? No início, muitos fornecedores só vendem à vista.", exemplo: "50" },
      { campo: "Prazo médio de pagamento (dias)", como: "Em quantos dias, em média, você paga as compras a prazo.", exemplo: "30" },
      { campo: "Estoque médio (dias)", como: "Por quantos dias o estoque costuma ficar parado até ser vendido. Serviços sem estoque usam 0.", exemplo: "20" },
      { campo: "Estoque inicial", como: "Valor em reais, a preço de custo, dos materiais comprados para abrir.", exemplo: "R$ 10.800 (60 unidades de R$ 180)" },
    ],
  },
  // Resumo do investimento
  resumoInvestimento: {
    finalidade: "Mostra quanto dinheiro é preciso para abrir. É calculado pelo plano, não há o que preencher.",
    leitura: true,
    itens: [
      { campo: "Total investimento fixo", como: "Soma de todos os bens e gastos informados acima." },
      { campo: "Estoque inicial", como: "Valor informado em Prazos e estoques." },
      { campo: "Capital de giro", como: "Dinheiro para manter o negócio até as vendas entrarem. Aumenta quando você vende a prazo e cai quando compra a prazo." },
      { campo: "Investimento total", como: "Soma das três linhas. É a base do cálculo de retorno." },
      { campo: "Depreciação mensal", como: "Perda de valor dos bens por mês. O plano a considera como custo fixo." },
    ],
  },
  // Produtos
  produtos: {
    finalidade: "Estima a venda de produtos em um mês típico, com o negócio já funcionando. Os meses mais fracos são ajustados depois, em Sazonalidade.",
    itens: [
      { campo: "Descrição", como: "Uma linha por produto. Agrupe itens parecidos.", exemplo: "Sensor de umidade" },
      { campo: "Quantidade", como: "Unidades vendidas por mês. Baseie-se na capacidade e em conversas com clientes.", exemplo: "40" },
      { campo: "Custo unitário", como: "Quanto você gasta em materiais para ter uma unidade. Não inclua aluguel nem salários, que entram em outras telas.", exemplo: "R$ 180" },
      { campo: "Preço de venda", como: "Quanto o cliente paga por unidade.", exemplo: "R$ 450" },
    ],
  },
  // Serviços
  servicos: {
    finalidade: "Estima a venda de serviços em um mês típico. Se só vende produtos, deixe sem itens.",
    itens: [
      { campo: "Descrição", como: "Uma linha por tipo de serviço.", exemplo: "Instalação em campo" },
      { campo: "Quantidade", como: "Quantos atendimentos ou horas você vende por mês.", exemplo: "10" },
      { campo: "Custo unitário", como: "Gasto direto para prestar cada serviço, como material e deslocamento.", exemplo: "R$ 40" },
      { campo: "Preço de venda", como: "Quanto o cliente paga por atendimento ou hora, na mesma medida da quantidade.", exemplo: "R$ 150" },
    ],
  },
  // Resumo do faturamento
  resumoFaturamento: {
    finalidade: "Confere a receita mensal prevista. É calculado pelo plano.",
    leitura: true,
    itens: [
      { campo: "Total do faturamento", como: "Soma de quantidade vezes preço de todos os produtos e serviços. Não é lucro: os custos ainda serão descontados.", exemplo: "40 x R$ 450 + 10 x R$ 150 = R$ 19.500" },
    ],
  },
  // Funcionários
  funcionarios: {
    finalidade: "Calcula o custo mensal da equipe contratada. Os sócios não entram aqui: a retirada deles é o pró-labore.",
    itens: [
      { campo: "Cargo", como: "Uma linha por cargo.", exemplo: "Montador" },
      { campo: "Quantidade", como: "Quantas pessoas ocuparão esse cargo.", exemplo: "1" },
      { campo: "Salário", como: "Salário bruto mensal de uma pessoa, sem encargos. O plano soma os encargos. Consulte o piso da categoria.", exemplo: "R$ 1.800" },
    ],
  },
  // Pró-labore e encargos
  proLabore: {
    finalidade: "Define a retirada mensal dos sócios e os encargos sobre salários.",
    itens: [
      { campo: "Pró-labore mensal", como: "Some o que todos os sócios vão retirar por mês pelo trabalho. Informe um valor realista, mesmo que comece menor.", exemplo: "R$ 4.000 (dois sócios de R$ 2.000)" },
      { campo: "INSS sobre o pró-labore", como: "Percentual que o plano soma ao pró-labore. Mantenha os 11% sugeridos, salvo orientação do contador.", exemplo: "11" },
      { campo: "Alíquota de encargos informada por você", como: "Deixe 0 para o plano usar o percentual do regime tributário. Preencha só se o contador informar outro.", exemplo: "0" },
    ],
  },
  // Custos fixos mensais
  custosFixos: {
    finalidade: "Reúne o que você paga todo mês, vendendo ou não. Use o valor mensal; se a conta for anual, divida por 12. Deixe 0 no que não se aplica.",
    itens: [
      { campo: "Água", como: "Média das contas do imóvel.", exemplo: "R$ 80" },
      { campo: "Luz", como: "Considere os equipamentos que ficarão ligados.", exemplo: "R$ 350" },
      { campo: "Telefone e internet", como: "Some celular e internet da empresa.", exemplo: "R$ 200" },
      { campo: "Contador", como: "Peça o valor da mensalidade a um escritório.", exemplo: "R$ 400" },
      { campo: "Despesas com veículos", como: "Combustível, seguro e manutenção por mês.", exemplo: "R$ 500" },
      { campo: "Material de expediente e consumo", como: "Papel, limpeza, café e itens de uso diário.", exemplo: "R$ 120" },
      { campo: "Aluguel", como: "Valor mensal do contrato.", exemplo: "R$ 1.200" },
      { campo: "Seguros", como: "Seguro do imóvel e dos equipamentos, dividido por 12.", exemplo: "R$ 90" },
      { campo: "Propaganda e publicidade", como: "Média mensal das ações da tela Marketing.", exemplo: "R$ 600" },
      { campo: "Manutenção", como: "Reserva para consertos.", exemplo: "R$ 150" },
      { campo: "Condomínio", como: "Valor mensal, se houver.", exemplo: "0" },
      { campo: "Despesas de viagem", como: "Passagens, hospedagem e alimentação, em média por mês.", exemplo: "R$ 300" },
      { campo: "Serviços de terceiros", como: "Serviços contratados todo mês, como limpeza e assinatura de sistemas.", exemplo: "R$ 250" },
      { campo: "Ônibus, táxis e selos", como: "Transporte urbano e correio.", exemplo: "R$ 100" },
    ],
  },
  // Outros custos fixos
  outrosFixos: {
    finalidade: "Inclui gastos mensais que não estão na lista anterior.",
    itens: [
      { campo: "Descrição", como: "Um gasto por linha, sem repetir o que já foi lançado.", exemplo: "Hospedagem do aplicativo" },
      { campo: "Valor mensal", como: "Média por mês.", exemplo: "R$ 180" },
    ],
  },
  // Comissões
  comissoes: {
    finalidade: "Calcula o que é pago a vendedores ou parceiros conforme as vendas.",
    itens: [
      { campo: "Descrição", como: "Quem recebe a comissão.", exemplo: "Cooperativa parceira" },
      { campo: "Parte do faturamento", como: "Que parte das vendas passa por essa pessoa. Se for tudo, use 100.", exemplo: "30" },
      { campo: "Percentual sobre essa parte", como: "Percentual pago sobre essas vendas.", exemplo: "5" },
    ],
  },
  // Cartões
  cartoes: {
    finalidade: "Calcula as taxas cobradas pelas operadoras de cartão.",
    itens: [
      { campo: "Descrição", como: "Uma linha por modalidade.", exemplo: "Crédito parcelado" },
      { campo: "Parte do faturamento", como: "Que parte das vendas é paga nessa modalidade.", exemplo: "40" },
      { campo: "Percentual sobre essa parte", como: "Taxa cobrada pela operadora, informada no contrato da maquininha.", exemplo: "3,5" },
    ],
  },
  // Inadimplência
  inadimplencia: {
    finalidade: "Reserva uma margem para vendas que não serão pagas.",
    itens: [
      { campo: "Inadimplência sobre o faturamento", como: "De cada 100 reais vendidos, quantos você acredita que não vai receber? Mantenha 1,5% se ainda não tiver histórico. Use 0 se só vender à vista.", exemplo: "1,5" },
    ],
  },
  // Outros custos variáveis
  outrosVariaveis: {
    finalidade: "Inclui gastos que crescem com as vendas e não são material, comissão nem taxa de cartão.",
    itens: [
      { campo: "Descrição", como: "Um gasto por linha.", exemplo: "Frete e embalagem" },
      { campo: "Valor mensal", como: "Total do mês para a quantidade informada em Faturamento.", exemplo: "R$ 800 (40 envios de R$ 20)" },
    ],
  },
  // Regime tributário
  regime: {
    finalidade: "Define como os impostos serão calculados. Escolha um regime e veja o efeito em Comparação dos regimes. Confirme a decisão com um contador.",
    itens: [
      { campo: "Regime tributário", como: "Para quem começa, as opções mais comuns são MEI, com faturamento de até R$ 81.000 por ano neste plano, e Simples Nacional, de até R$ 4,8 milhões. Lucro Presumido e Lucro Real atendem empresas maiores ou impedidas de optar pelo Simples.", exemplo: "Simples Nacional" },
      { campo: "Ocupação do MEI", como: "Aparece quando o regime é MEI. Comece a digitar e escolha uma sugestão da lista. Se a ocupação não estiver nela, o negócio não pode ser MEI neste plano." },
      { campo: "Alíquota de ISS", como: "Aparece no Presumido e no Real. Percentual cobrado pela prefeitura sobre serviços; consulte o seu município.", exemplo: "5" },
      { campo: "Vendas com ICMS para Sul e Sudeste", como: "Valor mensal vendido para essas regiões. O plano soma o ICMS dessas vendas ao que já calcula sobre os produtos. Use 0 se não houver.", exemplo: "0" },
      { campo: "Vendas com ICMS para Norte e Nordeste", como: "Valor mensal vendido para essas regiões, na mesma lógica. Use 0 se não houver.", exemplo: "0" },
      { campo: "Compras com ICMS de Sul e Sudeste", como: "Valor mensal comprado de fornecedores dessas regiões. Gera crédito que reduz o ICMS.", exemplo: "0" },
      { campo: "Compras com ICMS de Norte e Nordeste", como: "Valor mensal comprado de fornecedores dessas regiões. Gera crédito que reduz o ICMS.", exemplo: "0" },
    ],
  },
  // Atividades
  atividades: {
    finalidade: "Informa quanto da receita vem de cada tipo de atividade, porque cada uma paga um imposto diferente. No MEI, estas linhas não mudam o valor do imposto.",
    itens: [
      { campo: "Atividade", como: "Escolha a opção mais próxima do que você faz. Quem fabrica e também presta serviço adiciona duas linhas.", exemplo: "Indústria" },
      { campo: "Receita mensal", como: "Quanto do faturamento mensal vem dessa atividade. A soma das linhas deve ser igual ao total da tela Faturamento. Se aparecer um aviso de diferença, use o botão \"Usar o faturamento\".", exemplo: "R$ 18.000" },
    ],
  },
  // Comparação dos regimes
  comparacaoRegimes: {
    finalidade: "Compara quanto o negócio pagaria por mês em cada regime. É calculada pelo plano, com tabelas da planilha de origem que podem estar desatualizadas. Confirme com um contador.",
    leitura: true,
    itens: [
      { campo: "Total de impostos", como: "Soma dos impostos sobre vendas e lucro no mês." },
      { campo: "Impostos sobre o faturamento", como: "Quanto dos seus 100 reais de venda vai para impostos." },
      { campo: "Total de encargos", como: "Encargos sobre salários e pró-labore no mês." },
      { campo: "Total geral", como: "Impostos mais encargos. Compare esta linha entre as colunas: o menor valor é o regime mais econômico. No MEI, o total inclui só o imposto mensal (DAS), sem os encargos de funcionário. Uma coluna com aviso de limite ou de atividade vetada indica um regime que não pode ser usado com os dados informados. Se ele for o regime escolhido, o imposto entra como zero na DRE: troque de regime. Em atividades como software, o Simples costuma ficar mais barato quando folha, pró-labore e FGTS somam 28% ou mais do faturamento." },
    ],
  },
  // Financiamento principal
  finPrincipal: {
    finalidade: "Calcula a parcela do empréstimo usado para abrir o negócio. Use os dados da simulação do banco. Se não vai financiar, deixe o valor em 0.",
    itens: [
      { campo: "Valor financiado", como: "Quanto vai pedir emprestado, sem juros.", exemplo: "R$ 50.000" },
      { campo: "Prazo (meses)", como: "Total de meses até quitar, já incluindo a carência.", exemplo: "36" },
      { campo: "Juros ao mês", como: "Taxa mensal da proposta. Se o banco informar só a taxa anual, peça a mensal.", exemplo: "0,79" },
      { campo: "Tarifas", como: "Soma das tarifas do contrato, em reais. Entra no valor a pagar.", exemplo: "R$ 500" },
      { campo: "Carência (meses)", como: "Meses iniciais em que você paga só os juros. Use 0 se não houver.", exemplo: "6" },
      { campo: "IOF", como: "Imposto sobre o empréstimo. Mantenha 1,5% ou use o da proposta.", exemplo: "1,5" },
    ],
  },
  // Segundo financiamento
  fin2: {
    finalidade: "Registra outro empréstimo, se houver. Deixe em 0 se não se aplica.",
    itens: ITENS_FINANCIAMENTO_EXTRA,
  },
  // Terceiro financiamento
  fin3: {
    finalidade: "Registra mais um empréstimo, se houver. Deixe em 0 se não se aplica.",
    itens: ITENS_FINANCIAMENTO_EXTRA,
  },
  // Outros financiamentos
  finOutros: {
    finalidade: "Reúne dívidas cuja parcela você já conhece, como um consórcio ou empréstimo de família.",
    itens: [
      { campo: "Valor total de outros financiamentos", como: "Soma do valor emprestado.", exemplo: "R$ 10.000" },
      { campo: "Parcela mensal de outros financiamentos", como: "Soma das parcelas do mês. O plano considera essa parcela em todos os 60 meses.", exemplo: "R$ 500" },
    ],
  },
  // Resumo do financiamento
  resumoFinanciamento: {
    finalidade: "Mostra o peso das parcelas no mês. É calculado pelo plano.",
    leitura: true,
    itens: [
      { campo: "Total financiado", como: "Soma dos valores emprestados, sem IOF, tarifas e juros." },
      { campo: "IOF do financiamento principal", como: "Imposto em reais, somado ao valor a pagar." },
      { campo: "Parcela do financiamento principal", como: "Parcela depois da carência." },
      { campo: "Parcela mensal total", como: "Soma de todas as parcelas. Compare com o resultado operacional na DRE: ele precisa ser maior para o negócio pagar a dívida." },
    ],
  },
  // Tabela de amortização
  amortizacao: {
    finalidade: "Mostra mês a mês como a dívida principal diminui. É calculada pelo plano.",
    leitura: true,
    itens: [
      { campo: "Juros", como: "Custo do empréstimo no mês. Diminui com o tempo." },
      { campo: "Amortização", como: "Parte da prestação que reduz a dívida. Fica em zero durante a carência." },
      { campo: "Prestação", como: "Juros mais amortização: o que sai do caixa no mês." },
      { campo: "Saldo devedor", como: "Quanto ainda falta pagar, sem os juros futuros." },
    ],
  },
  // Início da atividade
  inicio: {
    finalidade: "Define o primeiro mês da projeção de 5 anos.",
    itens: [
      { campo: "Data de início", como: "Data prevista para começar a vender, não a data de abertura do CNPJ.", exemplo: "01/03/2027" },
    ],
  },
  // Projeção por ano
  projecao: {
    finalidade: "Ajusta as vendas de cada mês, porque nenhum negócio vende o mesmo valor o ano todo. O ponto de partida é o faturamento mensal da tela Faturamento.",
    itens: [
      { campo: "Reajuste do custo fixo", como: "Aumento esperado dos custos fixos. O botão copia estágio e índice do Ano 1 para os demais anos e soma esse percentual a cada um. Cada clique soma de novo. Para um aumento de 5% ao ano, ajuste depois a variação de cada ano: 5 no Ano 2, 10,25 no Ano 3 e assim por diante.", exemplo: "5" },
      { campo: "Variação do custo fixo", como: "Diferença, em percentual, dos custos fixos daquele ano em relação ao total da tela Custos. No Ano 1, mantenha 0. Use valor negativo para redução.", exemplo: "5" },
      { campo: "Estágio", como: "Quanto da operação já funciona no mês: 1 é plena, 0,5 é metade. Escreva NA nos meses sem atividade, que ficam sem receita e sem custo fixo. Se usar o botão de replicar, volte para 1 os meses dos Anos 2 a 5 em que a operação já estará completa.", exemplo: "0,5 no primeiro mês" },
      { campo: "Índice", como: "Compara o mês com o mês típico: 1 é igual, 0,8 é 20% abaixo, 1,2 é 20% acima. Use o histórico do setor ou pergunte a quem já atua nele.", exemplo: "1,2 em dezembro" },
    ],
  },
  // Parâmetros dos indicadores
  parametros: {
    finalidade: "Define as premissas dos indicadores desta tela. Se tiver dúvida, mantenha os valores sugeridos.",
    itens: [
      { campo: "Taxa mínima de atratividade (TMA)", como: "Rendimento anual que você teria aplicando o dinheiro com segurança. O negócio deve render mais do que isso.", exemplo: "11,35" },
      { campo: "Dias úteis por mês", como: "Quantos dias por mês o negócio abre.", exemplo: "22" },
      { campo: "Lucro mensal desejado", como: "Quanto quer que sobre por mês, além do pró-labore.", exemplo: "R$ 3.000" },
      { campo: "Percentual dos cenários", como: "Variação testada na Simulação de cenários para preço, vendas e custos.", exemplo: "10" },
      { campo: "Desconto da política comercial", como: "Desconto testado na Simulação de cenários.", exemplo: "10" },
      { campo: "Método do capital de giro", como: "Ciclo financeiro usa os prazos informados em Investimentos e é o recomendado. Saldo do balanço usa valores a receber, estoque e valores a pagar.", exemplo: "Ciclo financeiro" },
      { campo: "Realização do previsto", como: "Quatro níveis de venda para testar, em relação ao previsto. 50 significa vender metade; 150, vender 50% a mais.", exemplo: "5, 50, 100 e 150" },
    ],
  },
  // Demonstrativo de resultados (DRE)
  dre: {
    finalidade: "Mostra, em um mês típico, o caminho do que entra até o que sobra. É calculado pelo plano.",
    leitura: true,
    itens: [
      { campo: "Receita Total", como: "Tudo o que foi vendido, à vista e a prazo." },
      { campo: "Custos Variáveis Totais", como: "Gastos que crescem com as vendas, como material, impostos e comissões." },
      { campo: "Margem de Contribuição", como: "O que sobra das vendas para pagar os custos fixos. Se for negativa, vender mais aumenta o prejuízo: reveja preço e custo." },
      { campo: "Custos Fixos Totais", como: "Gastos que existem mesmo sem vendas." },
      { campo: "Resultado Operacional", como: "O que sobra da operação, antes das parcelas de financiamento." },
      { campo: "Investimentos", como: "Parcelas mensais dos financiamentos." },
      { campo: "Imposto de Renda e Contribuição Social", como: "Impostos sobre o lucro, só no Lucro Presumido e no Lucro Real. No MEI e no Simples fica em zero, porque já estão na guia mensal." },
      { campo: "Resultado Líquido Financeiro", como: "O que sobra no fim. Negativo indica que o negócio não se paga com os dados atuais." },
    ],
  },
  // Indicadores de viabilidade
  indicadores: {
    finalidade: "Resume se vale a pena investir no negócio. É calculado pelo plano.",
    leitura: true,
    itens: [
      { campo: "Valor presente líquido (VPL)", como: "Ganho dos 5 anos, em valores de hoje, descontado o investimento. Positivo indica que o negócio rende mais do que a TMA." },
      { campo: "Taxa interna de retorno (TIR)", como: "Rendimento anual do negócio. Deve ser maior do que a TMA." },
      { campo: "Ponto de equilíbrio", como: "Quanto vender para não ter prejuízo. O operacional cobre os custos, o financeiro inclui as parcelas e o econômico inclui o lucro desejado." },
      { campo: "Lucratividade média", como: "Quanto sobra de cada 100 reais vendidos. Aparece n/d quando algum mês da Sazonalidade está sem receita." },
      { campo: "Rentabilidade média", como: "Quanto do investimento volta por mês." },
      { campo: "Rentabilidade em 60 meses", como: "Segue a conta da planilha de origem, que soma resultados acumulados e produz valores muito altos. Prefira a rentabilidade média." },
      { campo: "Grau de endividamento", como: "Parte do investimento paga com financiamentos. Quanto maior, maior o risco." },
      { campo: "Capital de giro pelo ciclo financeiro", como: "Dinheiro necessário para cobrir o intervalo entre pagar e receber." },
      { campo: "Rotação do estoque", como: "Quantos dias de venda o estoque inicial cobre." },
      { campo: "Payback", como: "Em quantos meses o investimento retorna. O operacional desconsidera as parcelas; o final as inclui." },
    ],
  },
  // Realização do previsto
  realizacao: {
    finalidade: "Mostra o resultado do mês se você vender menos ou mais do que o previsto. É calculada com os percentuais definidos em Parâmetros dos indicadores.",
    leitura: true,
    itens: [
      { campo: "Receita", como: "Receita de cada nível de venda." },
      { campo: "Resultado", como: "O que sobra em cada nível. Procure a primeira coluna positiva: o mínimo que precisa vender está entre ela e a coluna anterior." },
      { campo: "Lucratividade", como: "Quanto sobra de cada 100 reais vendidos naquele nível." },
      { campo: "Rentabilidade", como: "Retorno sobre o investimento fixo no mês. A primeira coluna aparece sempre em zero, como na planilha de origem." },
    ],
  },
  // Receita e lucro nos 5 anos
  graficoReceitaLucro: {
    finalidade: "Mostra a evolução do negócio ano a ano, com a sazonalidade informada.",
    leitura: true,
    itens: [
      { campo: "Receita", como: "Total vendido em cada ano." },
      { campo: "Lucro líquido", como: "O que sobra em cada ano. Em vermelho, houve prejuízo. É comum no primeiro ano; a partir do segundo, reveja vendas e custos." },
    ],
  },
  // Composição dos custos
  graficoCustos: {
    finalidade: "Mostra onde o dinheiro é gasto em um mês típico.",
    leitura: true,
    itens: [
      { campo: "Valor mensal", como: "A barra mais longa é o maior gasto. Comece por ela ao procurar economia." },
    ],
  },
  // Simulação de cenários
  cenarios: {
    finalidade: "Testa o efeito de uma mudança por vez no resultado do mês. Os percentuais vêm de Parâmetros dos indicadores.",
    leitura: true,
    itens: [
      { campo: "Acréscimo de preço", como: "Cobrar mais e vender a mesma quantidade." },
      { campo: "Acréscimo de vendas", como: "Vender mais pelo mesmo preço." },
      { campo: "Redução do custo da mercadoria", como: "Comprar ou produzir mais barato." },
      { campo: "Redução do custo fixo", como: "Gastar menos com a estrutura." },
      { campo: "Descontos", como: "Vender com desconto sem aumentar a quantidade." },
      { campo: "Resultado final", como: "Compare esta coluna entre as linhas: o maior valor aponta a mudança que mais ajuda o seu negócio." },
    ],
  },
} satisfies Record<string, Orientacao>
