import type { Orientacao } from "@/components/shared/BotaoOrientacao"

/** Chave = nome do quadrante ou seção; título = cabeçalho do cartão na tela. */
export const ORIENTACOES_ESTRATEGICO = {
  // Identificação do plano
  capa: {
    finalidade: "Identifica de quem é o plano. Estes dados aparecem na lista de planos e no relatório.",
    itens: [
      { campo: "Nome da empresa", como: "Escreva o nome que o cliente vai conhecer. Se ainda não houver um definitivo, use um provisório e troque depois.", exemplo: "AgroSensor" },
      { campo: "Nome do empreendedor", como: "Nome completo de quem responde pelo plano. Os demais sócios entram no Sumário.", exemplo: "Maria Souza" },
    ],
  },
  // Visão geral do negócio
  sumario: {
    finalidade: "Apresenta o negócio em poucos minutos de leitura. Você pode escrever uma versão inicial agora e revisar quando terminar as outras etapas.",
    itens: [
      { campo: "Resumo do negócio (obrigatório)", como: "Responda em três a cinco frases: o que você vende, para quem, que problema resolve e o que o diferencia dos concorrentes.", exemplo: "Vendemos sensores que medem a umidade do solo e avisam pelo celular a hora de irrigar. Atendemos pequenos produtores de frutas que hoje irrigam por estimativa." },
      { campo: "Dados dos empreendedores", como: "Para cada sócio, informe formação, experiência, principais habilidades, pontos a desenvolver e o que fará na empresa.", exemplo: "Maria, engenheira eletrônica, 6 anos em sistemas embarcados, cuida do produto. João, administrador, cuida das vendas." },
      { campo: "Setor de atividade", como: "Indique o setor (indústria, comércio, serviços ou agropecuária) e o ramo dentro dele.", exemplo: "Indústria, equipamentos eletrônicos para o campo" },
      { campo: "Forma jurídica", como: "Informe como a empresa está ou será registrada, quantos sócios terá e como as cotas serão divididas. Se ainda não decidiu, escreva a opção mais provável.", exemplo: "Sociedade Limitada, dois sócios com 50% cada" },
      { campo: "Fontes de recursos", como: "Diga de onde virá o dinheiro e quanto de cada origem: recursos próprios, investidores, editais de fomento ou banco. Os valores devem conversar com a tela Financiamento.", exemplo: "R$ 30.000 dos sócios e R$ 50.000 financiados" },
    ],
  },
  // Forças
  forcas: {
    finalidade: "Reconhece as vantagens que já existem dentro do negócio e dependem de você.",
    itens: [
      { campo: "Forças", como: "Adicione um item por vantagem, em uma frase curta. Pergunte-se: o que fazemos melhor do que os concorrentes? Que conhecimento, parceria ou recurso já temos?", exemplo: "Equipe com experiência em eletrônica e protótipo já testado em campo" },
    ],
  },
  // Fraquezas
  fraquezas: {
    finalidade: "Mostra o que precisa melhorar dentro do negócio, para planejar a solução.",
    itens: [
      { campo: "Fraquezas", como: "Adicione um item por ponto a desenvolver. Pergunte-se: o que falta em equipe, dinheiro, experiência ou processo? Seja franco, pois isso orienta o apoio da incubadora.", exemplo: "Nenhum sócio tem experiência em vendas" },
    ],
  },
  // Oportunidades
  oportunidades: {
    finalidade: "Registra o que acontece fora da empresa e pode favorecer o negócio.",
    itens: [
      { campo: "Oportunidades", como: "Adicione um item por situação externa favorável: tendências, novas regras, editais, mudanças de hábito. Se depende só de você, o lugar é em Forças.", exemplo: "Produtores buscam reduzir o consumo de água" },
    ],
  },
  // Ameaças
  ameacas: {
    finalidade: "Antecipa o que acontece fora da empresa e pode dificultar o negócio.",
    itens: [
      { campo: "Ameaças", como: "Adicione um item por risco externo: novos concorrentes, alta de custos, dependência de importação, mudanças nas regras. Se está sob o seu controle, o lugar é em Fraquezas.", exemplo: "Componentes importados sobem de preço com o dólar" },
    ],
  },
  // Produto
  produto: {
    finalidade: "Descreve o valor que o cliente recebe e como ele se compara ao que já existe no mercado. Responda aos aspectos que se aplicam e deixe os demais em branco.",
    itens: [
      { campo: "Qualidade", como: "Fale de durabilidade, resistência e confiabilidade, com números se tiver.", exemplo: "Resiste a chuva e sol por 5 anos" },
      { campo: "Imagem", como: "Descreva marca, embalagem e a impressão que o produto deve passar.", exemplo: "Visual simples, associado a tecnologia feita no Ceará" },
      { campo: "Inovação", como: "Diga o que o seu produto tem que os outros ainda não oferecem.", exemplo: "Funciona em área sem internet" },
      { campo: "Informação", como: "Conte que informações ajudam o cliente a decidir e como ele as recebe.", exemplo: "Vídeo de 2 minutos mostrando a instalação" },
      { campo: "Garantia", como: "Explique como o cliente corre menos risco: prazo, troca, teste ou devolução.", exemplo: "12 meses de garantia e 30 dias para devolver" },
      { campo: "Conveniência", como: "Mostre como você economiza tempo e esforço do cliente.", exemplo: "Instala sem ferramenta em 10 minutos" },
      { campo: "Serviços", como: "Liste os serviços que acompanham o produto, como entrega, instalação e suporte.", exemplo: "Suporte por mensagem em horário comercial" },
      { campo: "Outros", como: "Registre qualquer outro valor percebido pelo cliente." },
      { campo: "Posição frente à concorrência", como: "Em cada aspecto, compare-se ao principal concorrente: inferior, igual ou superior. Marque o que é verdade hoje, não o que pretende alcançar.", exemplo: "Superior em conveniência, igual em garantia" },
    ],
  },
  // Preço
  preco: {
    finalidade: "Define quanto cobrar, por que o cliente aceitaria pagar e como ele pagará.",
    itens: [
      { campo: "Posicionamento de preço", como: "Compare preço e qualidade com os concorrentes e escolha a combinação mais próxima.", exemplo: "Alto valor (preço médio, qualidade alta)" },
      { campo: "Justificativa do preço", como: "Explique o preço com três referências: quanto custa produzir, quanto cobram os concorrentes e quanto o cliente economiza ou ganha.", exemplo: "Custa R$ 180 para produzir, o concorrente cobra R$ 600 e nós cobraremos R$ 450" },
      { campo: "Condições de pagamento", como: "Liste as formas que você vai aceitar.", exemplo: "Pix, cartão de débito e crédito, boleto para empresas" },
      { campo: "Prazos de pagamento", como: "Diga em quanto tempo o cliente paga. Use o mesmo critério em Prazos e estoques, na tela Investimentos.", exemplo: "À vista ou em 3 vezes no cartão" },
      { campo: "Dados cadastrais para aprovar crédito", como: "Se vender a prazo por conta própria, liste o que vai pedir ao cliente. Se só vender à vista ou no cartão, escreva \"não se aplica\".", exemplo: "CPF ou CNPJ, telefone, endereço e consulta de crédito" },
    ],
  },
  // Promoção
  promocao: {
    finalidade: "Planeja as ações que despertam interesse e aceleram a venda. Preencha só as que pretende fazer, dizendo o que, quando e para quem.",
    itens: [
      { campo: "Concursos e sorteios", como: "Descreva o prêmio e como participar. Verifique antes se a ação exige autorização." },
      { campo: "Liquidações", como: "Diga o desconto, o período e o motivo.", exemplo: "10% de desconto na compra de 5 sensores" },
      { campo: "Cartões de fidelidade", como: "Explique o benefício de quem volta a comprar.", exemplo: "Na terceira compra, instalação gratuita" },
      { campo: "Brindes", como: "Diga o item e em que situação o cliente ganha.", exemplo: "Suporte de fixação na primeira compra" },
      { campo: "Eventos", como: "Liste feiras, demonstrações e visitas, com data aproximada.", exemplo: "Demonstração em duas feiras do agronegócio no ano" },
      { campo: "Parcerias", como: "Cite quem pode indicar ou vender com você e o que cada lado ganha.", exemplo: "Cooperativas indicam e recebem comissão" },
      { campo: "Outras ações de promoção", como: "Registre ideias que não cabem nos campos anteriores." },
    ],
  },
  // Comunicação
  comunicacao: {
    finalidade: "Define o que dizer, para quem e por quais meios. Preencha só os meios que pretende usar e deixe os demais em branco.",
    itens: [
      { campo: "Objetivo da mensagem", como: "Complete a frase: \"depois de ver a nossa mensagem, o cliente deve entender que...\".", exemplo: "Que é possível economizar água sem perder produção" },
      { campo: "Público a atingir", como: "Diga quem precisa receber a mensagem: consumidor final, empresas, revendedores ou representantes.", exemplo: "Donos de pequenas propriedades e técnicos agrícolas" },
      { campo: "Panfletos e cartazes", como: "Informe onde, quantos e com que frequência.", exemplo: "500 folhetos por trimestre em lojas agropecuárias" },
      { campo: "Internet e redes sociais", como: "Cite os canais, o tipo de conteúdo e a frequência.", exemplo: "Dois vídeos por semana no Instagram e atendimento pelo WhatsApp" },
      { campo: "Catálogos", como: "Diga se será impresso ou digital e quem recebe.", exemplo: "Catálogo em PDF para revendas" },
      { campo: "Rádio e televisão", como: "Informe o veículo, o horário e o período.", exemplo: "Programa rural de rádio, aos sábados, por 2 meses" },
      { campo: "Outdoor e placas", como: "Diga o local e por quanto tempo.", exemplo: "Placa na entrada da loja parceira" },
      { campo: "Revistas e jornais", como: "Cite a publicação e a frequência." },
      { campo: "Outros meios", como: "Registre qualquer outro meio previsto.", exemplo: "Palestras em escolas técnicas" },
    ],
  },
  // Distribuição
  distribuicao: {
    finalidade: "Mostra como o produto chega ao cliente e avalia o ponto comercial. Se o negócio não terá ponto físico, responda aos canais e deixe os campos do ponto em branco.",
    itens: [
      { campo: "Canais de distribuição", como: "Marque todos os canais que pretende usar no primeiro ano.", exemplo: "Internet e representantes" },
      { campo: "Outros canais", como: "Descreva canais que não estão na lista.", exemplo: "Venda pela cooperativa" },
      { campo: "Contrato de locação", como: "Diga se o ponto é próprio ou alugado, o valor, o prazo e se já tem alvará.", exemplo: "Sala alugada, R$ 1.200 por mês, contrato de 24 meses" },
      { campo: "Visibilidade do ponto", como: "Responda: é fácil localizar? Há algo que esconda a fachada?", exemplo: "Fachada visível da avenida" },
      { campo: "Acesso ao ponto", como: "Observe estacionamento, transporte, degraus e rampas para pessoas com deficiência.", exemplo: "Rampa na entrada e duas vagas" },
      { campo: "Fluxo de pessoas", como: "Conte quantas pessoas passam em horários diferentes e anote quando há mais movimento.", exemplo: "Cerca de 80 pessoas por hora pela manhã" },
      { campo: "Concorrência próxima", como: "Liste os concorrentes por perto e diga se atrapalham ou atraem público.", exemplo: "Duas lojas agropecuárias na mesma rua" },
      { campo: "Estratégia para se destacar", como: "Diga o que fará o cliente notar e escolher o seu ponto.", exemplo: "Horta demonstrativa na vitrine" },
    ],
  },
  // Força de vendas
  forcaVendas: {
    finalidade: "Planeja quem vende, como é pago e como se prepara. Se os próprios sócios venderem no início, descreva como farão isso.",
    itens: [
      { campo: "Perfil dos vendedores", como: "Descreva experiência, conhecimento do produto e jeito de atender.", exemplo: "Técnico agrícola com contato com produtores" },
      { campo: "Organização da equipe", como: "Informe quantas pessoas, a região ou carteira de cada uma e quem acompanha os resultados.", exemplo: "Um sócio e um vendedor, cada um com uma região" },
      { campo: "Remuneração", como: "Diga se haverá salário fixo, comissão, metas e prêmios. Lance o salário em Mão de obra e a comissão em Custos.", exemplo: "R$ 1.800 fixos e 5% de comissão" },
      { campo: "Treinamentos", como: "Liste o que a equipe precisa aprender sobre produto e vendas, e quando.", exemplo: "8 horas sobre instalação antes de começar" },
      { campo: "Aptidões necessárias", como: "Cite as habilidades indispensáveis para a função.", exemplo: "Boa comunicação e disposição para viajar" },
    ],
  },
  // Processo operacional
  processo: {
    finalidade: "Mostra se o negócio consegue produzir e atender o que pretende vender.",
    itens: [
      { campo: "Capacidade máxima de produção ou atendimento", como: "Calcule: quantas unidades ou clientes cada pessoa atende por dia, vezes pessoas, vezes dias de trabalho.", exemplo: "2 pessoas montam 5 sensores por dia cada; em 22 dias, 220 por mês" },
      { campo: "Volume inicial esperado", como: "Informe quanto pretende entregar nos primeiros meses. Deve ser menor que a capacidade e combinar com as quantidades da tela Faturamento.", exemplo: "40 sensores por mês" },
      { campo: "Estoques iniciais", como: "Liste os materiais necessários para abrir e a quantidade de cada um. O valor total entra em Prazos e estoques.", exemplo: "Componentes para 60 sensores" },
      { campo: "Funções e responsabilidades", como: "Escreva uma linha por pessoa ou cargo, com as tarefas de cada um.", exemplo: "Maria: montagem e testes. João: vendas, compras e financeiro" },
    ],
  },
  // Layout
  layout: {
    finalidade: "Organiza o espaço para o trabalho fluir com segurança e conforto. Imagine o caminho do material, da chegada até a entrega.",
    itens: [
      { campo: "Fluxos de pessoas, materiais e produtos", como: "Descreva o passo a passo, na ordem em que acontece.", exemplo: "Recebimento, estoque, montagem, teste, embalagem e envio" },
      { campo: "Espaço útil", como: "Informe a área em metros quadrados e como será dividida.", exemplo: "40 m²: 25 de produção, 10 de estoque e 5 de atendimento" },
      { campo: "Disposição dos postos de trabalho", como: "Diga onde fica cada atividade e o que precisa estar perto.", exemplo: "Bancada de teste ao lado da montagem" },
      { campo: "Movimentação de pessoas e materiais", como: "Explique como equipe, clientes e mercadorias circulam sem se cruzar.", exemplo: "Clientes só na recepção; material entra pelos fundos" },
      { campo: "Ambiente", como: "Comente iluminação, ventilação, ruído e temperatura, e como isso favorece o trabalho.", exemplo: "Ar-condicionado e luz branca na bancada" },
      { campo: "Conforto e acessibilidade", como: "Diga como recebe bem clientes, equipe e pessoas com deficiência.", exemplo: "Banheiro acessível e cadeiras na recepção" },
      { campo: "Áreas restritas", como: "Liste os espaços de acesso limitado e quem pode entrar.", exemplo: "Estoque, só sócios e montador" },
    ],
  },
  // Observações do consultor
  parecer: {
    finalidade: "Reúne a análise final do consultor. O empreendedor não precisa preencher esta seção.",
    itens: [
      { campo: "Observações", como: "Consultor: registre os pontos fortes, os ajustes pedidos e os próximos passos com prazo.", exemplo: "Rever o preço e validar a demanda com 10 clientes em 30 dias" },
    ],
  },
} satisfies Record<string, Orientacao>
