import { businessPlanSchema, planoPadrao } from "@/features/plano/schema"
import { planoDaStartup, type StartupId } from "@/features/prototipo/tipos"
import type { BusinessPlan } from "@/types/business-plan"

// Adaptado de scripts/criar-plano-exemplo.mjs. Tudo fictício.
const mareClara = {
  capa: { empresa: "Maré Clara Tecnologia Ltda.", cliente: "Incubadora CriarCE" },
  sumario: {
    resumoNegocio:
      "A Maré Clara desenvolve um monitor de qualidade da água para pequenas pisciculturas. Uma boia mede oxigênio, pH e temperatura e avisa o produtor antes que a água saia da faixa segura para os peixes.",
    dadosEmpresarios: "Dois sócios: um engenheiro eletricista com experiência em sistemas embarcados e uma engenheira de pesca.",
    setor: "Aquicultura e IoT",
    formaJuridica: "Sociedade limitada, optante pelo Simples Nacional",
    fontesRecursos: "Capital próprio dos sócios e financiamento para a bancada de montagem.",
  },
  mercado: {
    necessidades: {
      necessidadesClientes: "Piscicultores precisam saber a condição da água durante a noite, reduzir a mortandade e gastar menos com aeração.",
      descricaoProdutoServico: "Boia com sondas, gateway LoRa e assinatura mensal do painel com alertas por mensagem.",
      cicloVida: "INTRODUCAO",
    },
    segmentacao: {
      geografica: "Ceará, com foco inicial no Vale do Jaguaribe e no entorno do açude Castanhão.",
      demografica: "Piscicultores familiares e associações com até 20 viveiros.",
      cultural: "Público que valoriza recomendações práticas e atendimento próximo.",
      psicografica: "Produtores abertos a inovação, muitas vezes ligados a associações.",
      organizacional: "Associações e cooperativas de piscicultores.",
    },
    consumidores: {
      pf: {
        idade: "30 a 60 anos",
        poderAquisitivo: "Renda média, com acesso a crédito rural",
        comoSeInforma: "Associações, técnicos de campo e grupos de mensagem",
        criteriosDecisao: "Redução de perdas comprovada e suporte local",
      },
      pj: {
        tamanhoEmpresa: "Associações e cooperativas de pequeno porte",
        frequenciaCompra: "Compras a cada ciclo de cultivo",
        suporteTecnico: "Instalação no viveiro e treinamento dos associados",
      },
    },
    fornecedores: [
      {
        produtoInsumo: "Sondas de oxigênio, pH e temperatura",
        fornecedores: "Distribuidor nacional de instrumentação",
        periodicidadeCompra: "Trimestral",
        volumesMinimos: "20 conjuntos por pedido",
        condicoesPagamentoEntrega: "30 dias, entrega em 20 dias",
      },
      {
        produtoInsumo: "Cascos flutuantes com proteção contra água",
        fornecedores: "Injetora em Maracanaú",
        periodicidadeCompra: "Bimestral",
        volumesMinimos: "50 unidades",
        condicoesPagamentoEntrega: "À vista, retirada na fábrica",
      },
    ],
    concorrentes: [
      {
        nome: "Medidor portátil importado",
        tipo: "INDIRETO",
        produtosServicos: "Aparelho de medição manual",
        pontosFortes: "Precisão e marca conhecida",
        pontosFracos: "Exige visita ao viveiro e não avisa à noite",
      },
      {
        nome: "Estação automatizada para grandes fazendas",
        tipo: "DIRETO",
        produtosServicos: "Sensores fixos com aeração automática",
        pontosFortes: "Sistema completo",
        pontosFracos: "Preço alto para pequenos produtores",
      },
    ],
  },
  fofa: {
    forcas: ["Equipe com domínio de eletrônica e de piscicultura", "Alerta em tempo de agir", "Custo menor que o das estações automatizadas"],
    fraquezas: ["Marca ainda pouco conhecida", "Capacidade de produção limitada"],
    oportunidades: ["Crescimento da piscicultura no estado", "Linhas de crédito para inovação no campo"],
    ameacas: ["Variação do preço das sondas importadas", "Períodos de açudes com pouco volume"],
  },
  marketing: {
    produto: {
      qualidade: { descricao: "Sondas calibradas para água doce de viveiro", posicao: "SUPERIOR" },
      inovacao: { descricao: "Rede LoRa de longo alcance, sem depender de internet no viveiro", posicao: "SUPERIOR" },
      servicos: { descricao: "Instalação, calibração e treinamento inclusos", posicao: "IGUAL" },
    },
    preco: {
      posicionamento: "ALTO_VALOR",
      justificativa: "Preço abaixo das estações automatizadas, com o alerta que o medidor manual não oferece.",
      condicoesPagamento: "Pix, boleto e cartão em até 6 vezes",
    },
    promocao: { eventos: "Demonstrações em dias de campo de piscicultura", parcerias: "Associações e técnicos de extensão" },
    comunicacao: {
      objetivoMensagem: "Mostrar a redução de perdas com casos de produtores da região",
      publico: "Piscicultores familiares e associações",
      internet: "Vídeos curtos em redes sociais e site com perguntas frequentes",
    },
    distribuicao: { canais: ["REPRESENTANTES", "INTERNET"], estrategiaDestaque: "Representantes ligados às associações" },
    forcaVendas: { perfil: "Técnicos de pesca com perfil consultivo", remuneracao: "Fixo mais comissão sobre vendas" },
  },
  operacional: {
    capacidadeMaxima: "40 boias por mês",
    volumeInicial: "20 boias por mês",
    estoquesIniciais: "Sondas e componentes para dois meses de produção",
    funcoes: "Montagem e calibração, instalação no viveiro, suporte e vendas.",
  },
  financeiro: {
    dataInicio: "2027-01-01",
    investimentoFixo: {
      maquinas: { itens: [{ descricao: "Estação de solda e retrabalho", valor: 6500 }, { descricao: "Impressora 3D", valor: 8900 }] },
      moveis: { itens: [{ descricao: "Bancadas de montagem e calibração", valor: 4200 }] },
      computadores: { itens: [{ descricao: "Notebooks", valor: 12000 }] },
      veiculos: { itens: [{ descricao: "Utilitário para instalações", valor: 68000 }] },
    },
    prazosEstoques: { percentualPrazoVenda: 40, diasPrazoVenda: 30, percentualPrazoCompra: 50, diasPrazoCompra: 30, diasEstoque: 45, estoqueInicial: 18000 },
    faturamento: {
      produtos: [{ descricao: "Boia de monitoramento", quantidade: 20, custoUnitario: 780, preco: 1890 }],
      servicos: [{ descricao: "Assinatura do painel com alertas", quantidade: 120, custoUnitario: 35, preco: 149 }],
    },
    maoDeObra: {
      funcionarios: [
        { cargo: "Técnico de montagem", quantidade: 1, salario: 2200 },
        { cargo: "Técnico de campo", quantidade: 1, salario: 2600 },
      ],
      proLabore: 6000,
    },
    custosFixos: {
      agua: 120,
      luz: 650,
      telefone: 280,
      contador: 900,
      despesasVeiculos: 1400,
      materialExpediente: 200,
      aluguel: 2800,
      seguros: 350,
      propaganda: 1200,
      manutencao: 300,
      outros: [{ descricao: "Servidor em nuvem do painel", valor: 450 }],
    },
    outrosCustosVariaveis: {
      comissoes: [{ descricao: "Representantes", percentualFaturamento: 0.5, percentualComissao: 0.05 }],
      cartoes: [{ descricao: "Cartão de crédito", percentualFaturamento: 0.3, percentualComissao: 0.035 }],
    },
    regimeTributario: {
      tipo: "SIMPLES",
      atividades: [
        { atividade: "Indústria", receitaMensal: 37800 },
        { atividade: "Outros Serviços - Não Vetados", receitaMensal: 17880 },
      ],
    },
    financiamentos: { principal: { valor: 60000, carencia: 6, prazo: 36, juros: 0.0079, iof: 0.015, tarifas: 500 } },
  },
  parecer: { texto: "" },
  avaliacoes: {},
}

export function planoDeExemplo(id: StartupId): BusinessPlan {
  if (id === "marina") return { ...planoPadrao("Horta Viva"), id: planoDaStartup.marina }
  const agora = new Date().toISOString()
  return businessPlanSchema.parse({ id: planoDaStartup.caio, nome: "Maré Clara", criadoEm: agora, atualizadoEm: agora, ...mareClara })
}
