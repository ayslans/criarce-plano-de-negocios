// Cria um plano de exemplo com dados fictícios pela API do app.
// Uso: com `npm run dev` e `npm run dev:api` ativos, `node scripts/criar-plano-exemplo.mjs [http://localhost:3000]`
// Com login, defina CRIARCE_SESSAO com o valor do cookie `criarce_sessao` do navegador; o plano fica na conta dele.
const base = process.argv[2] ?? "http://localhost:3000"

const secoes = {
  capa: { empresa: "Sensora Agro Tecnologia Ltda.", cliente: "Incubadora CriarCE" },
  sumario: {
    resumoNegocio:
      "A Sensora Agro desenvolve sensores de umidade e temperatura do solo para pequenos produtores do semiárido. O kit envia leituras por rede LoRa para um painel web, que recomenda o melhor momento de irrigar e reduz o consumo de água.",
    dadosEmpresarios:
      "Duas sócias: uma engenheira eletricista com experiência em sistemas embarcados e uma agrônoma com atuação em extensão rural no Cariri.",
    setor: "Agtech e IoT",
    formaJuridica: "Sociedade limitada, optante pelo Simples Nacional",
    fontesRecursos: "Capital próprio das sócias e financiamento para a linha de montagem.",
  },
  mercado: {
    necessidades: {
      necessidadesClientes:
        "Produtores precisam irrigar com precisão, gastar menos água e energia e perder menos safra em períodos de estiagem.",
      descricaoProdutoServico:
        "Kit com três sensores de solo, gateway LoRa e assinatura mensal do painel de monitoramento com alertas por WhatsApp.",
      cicloVida: "INTRODUCAO",
    },
    segmentacao: {
      geografica: "Ceará, com foco inicial no Cariri e no Vale do Jaguaribe.",
      demografica: "Produtores familiares e cooperativas com áreas de 2 a 50 hectares.",
      cultural: "Público que valoriza recomendações práticas e atendimento próximo.",
      psicografica: "Produtores abertos a inovação, muitas vezes ligados a cooperativas.",
      organizacional: "Cooperativas agrícolas e associações de produtores.",
    },
    consumidores: {
      pf: {
        idade: "30 a 55 anos",
        poderAquisitivo: "Renda média, com acesso a crédito rural",
        comoSeInforma: "Cooperativas, feiras agropecuárias e grupos de WhatsApp",
        criteriosDecisao: "Economia de água comprovada e suporte local",
      },
      pj: {
        tamanhoEmpresa: "Cooperativas de pequeno e médio porte",
        frequenciaCompra: "Compras anuais, ligadas ao calendário agrícola",
        suporteTecnico: "Instalação em campo e treinamento dos cooperados",
      },
    },
    fornecedores: [
      {
        produtoInsumo: "Placas de circuito e componentes eletrônicos",
        fornecedores: "Distribuidor nacional de componentes",
        periodicidadeCompra: "Trimestral",
        volumesMinimos: "500 unidades por lote",
        condicoesPagamentoEntrega: "30 dias, entrega em 15 dias",
      },
      {
        produtoInsumo: "Caixas plásticas com proteção contra água",
        fornecedores: "Injetora em Maracanaú",
        periodicidadeCompra: "Bimestral",
        volumesMinimos: "200 unidades",
        condicoesPagamentoEntrega: "À vista, retirada na fábrica",
      },
    ],
    concorrentes: [
      {
        nome: "Fornecedor importado de estações meteorológicas",
        tipo: "INDIRETO",
        produtosServicos: "Estações completas de alto custo",
        pontosFortes: "Marca conhecida e precisão",
        pontosFracos: "Preço elevado e suporte distante",
      },
      {
        nome: "Startup de irrigação de outra região",
        tipo: "DIRETO",
        produtosServicos: "Sensores com aplicativo",
        pontosFortes: "Aplicativo bem avaliado",
        pontosFracos: "Sem cobertura no semiárido e sem rede LoRa",
      },
    ],
  },
  fofa: {
    forcas: ["Equipe com domínio técnico e agronômico", "Produto adaptado ao semiárido", "Custo menor que soluções importadas"],
    fraquezas: ["Marca ainda pouco conhecida", "Capacidade de produção limitada"],
    oportunidades: ["Programas estaduais de convivência com a seca", "Linhas de crédito para inovação no campo"],
    ameacas: ["Variação do preço dos componentes importados", "Entrada de concorrentes com mais capital"],
  },
  marketing: {
    produto: {
      qualidade: { descricao: "Sensores calibrados para solos arenosos e argilosos", posicao: "SUPERIOR" },
      inovacao: { descricao: "Rede LoRa de longo alcance sem depender de internet no campo", posicao: "SUPERIOR" },
      servicos: { descricao: "Instalação e treinamento inclusos", posicao: "IGUAL" },
    },
    preco: {
      posicionamento: "ALTO_VALOR",
      justificativa: "Preço abaixo das soluções importadas com resultado comparável.",
      condicoesPagamento: "Pix, boleto e cartão em até 6 vezes",
    },
    promocao: { eventos: "Demonstrações em feiras agropecuárias e dias de campo", parcerias: "Cooperativas e agentes de extensão rural" },
    comunicacao: {
      objetivoMensagem: "Mostrar a economia de água com casos reais de produtores da região",
      publico: "Produtores familiares e cooperativas",
      internet: "Vídeos curtos em redes sociais e site com calculadora de economia",
    },
    distribuicao: { canais: ["REPRESENTANTES", "INTERNET"], estrategiaDestaque: "Representantes ligados às cooperativas" },
    forcaVendas: { perfil: "Técnicos agrícolas com perfil consultivo", remuneracao: "Fixo mais comissão sobre vendas" },
  },
  operacional: {
    capacidadeMaxima: "120 kits por mês",
    volumeInicial: "70 kits por mês",
    estoquesIniciais: "Componentes para dois meses de produção",
    funcoes: "Montagem e testes, instalação em campo, suporte e vendas.",
  },
  financeiro: {
    dataInicio: "2027-01-01",
    investimentoFixo: {
      maquinas: { itens: [{ descricao: "Estação de solda e retrabalho", valor: 6500 }, { descricao: "Impressora 3D", valor: 8900 }] },
      moveis: { itens: [{ descricao: "Bancadas de montagem", valor: 4200 }] },
      computadores: { itens: [{ descricao: "Notebooks", valor: 12000 }] },
      veiculos: { itens: [{ descricao: "Utilitário para instalações", valor: 68000 }] },
    },
    prazosEstoques: {
      percentualPrazoVenda: 40,
      diasPrazoVenda: 30,
      percentualPrazoCompra: 50,
      diasPrazoCompra: 30,
      diasEstoque: 45,
      estoqueInicial: 18000,
    },
    faturamento: {
      produtos: [{ descricao: "Kit de sensores de solo", quantidade: 70, custoUnitario: 420, preco: 890 }],
      servicos: [{ descricao: "Assinatura do painel de monitoramento", quantidade: 120, custoUnitario: 35, preco: 149 }],
    },
    maoDeObra: {
      funcionarios: [
        { cargo: "Técnico de montagem", quantidade: 2, salario: 2200 },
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
        { atividade: "Indústria", receitaMensal: 62300 },
        { atividade: "Outros Serviços - Não Vetados", receitaMensal: 17880 },
      ],
    },
    financiamentos: { principal: { valor: 60000, carencia: 6, prazo: 36, juros: 0.0079, iof: 0.015, tarifas: 500 } },
  },
  parecer: {
    texto:
      "Plano consistente, com mercado bem definido e produto adequado ao semiárido. Recomenda-se validar o preço da assinatura com mais cooperativas e detalhar o plano de produção para 120 kits por mês.",
  },
  avaliacoes: { sumario: "Ótimo", mercado: "Bom", fofa: "Bom", "financeiro/investimentos": "Bom" },
}

const Origin = new URL(base).origin
const Cookie = `criarce_sessao=${process.env.CRIARCE_SESSAO ?? ""}`
const acesso = await fetch(`${base}/auth/token`, { method: "POST", headers: { Origin, Cookie } })
if (!acesso.ok) throw new Error(`POST /auth/token: ${acesso.status} ${await acesso.text()}`)
// 204: login desativado, sem token.
const autorizacao = acesso.status === 204 ? {} : { Authorization: `Bearer ${(await acesso.json()).access_token}` }

const cabecalhos = () => ({ "Content-Type": "application/json", "Idempotency-Key": crypto.randomUUID(), Origin, ...autorizacao })
const criado = await fetch(`${base}/api/plans`, { method: "POST", headers: cabecalhos(), body: JSON.stringify({ nome: "Sensora Agro (exemplo)" }) })
if (!criado.ok) throw new Error(`POST /api/plans: ${criado.status} ${await criado.text()}`)
const { id } = await criado.json()
let versao = criado.headers.get("Plano-Versao")

for (const [secao, dados] of Object.entries(secoes)) {
  const r = await fetch(`${base}/api/plans/${id}/sections/${secao}`, { method: "PATCH", headers: { ...cabecalhos(), "Plano-Base": versao }, body: JSON.stringify(dados) })
  if (!r.ok) throw new Error(`PATCH ${secao}: ${r.status} ${await r.text()}`)
  versao = r.headers.get("Plano-Versao")
}

console.log(`Plano criado: ${base}/planos/${id}/capa`)
