import type { CampoDef, OpcaoCampo } from "@/components/shared/CampoFormulario"

const area = (nome: string, rotulo: string, ajuda: string): CampoDef => ({ nome, rotulo, ajuda, tipo: "area" })

export const VALORES_PRODUTO = [
  { nome: "qualidade", rotulo: "Qualidade", ajuda: "O que garante que o produto ou serviço cumpre o que promete." },
  { nome: "imagem", rotulo: "Imagem", ajuda: "Como o cliente percebe a marca, a embalagem e o ambiente." },
  { nome: "inovacao", rotulo: "Inovação", ajuda: "O que há de novo ou diferente em relação ao que o mercado oferece." },
  { nome: "informacao", rotulo: "Informação", ajuda: "Como o cliente recebe orientação clara sobre o que está comprando." },
  { nome: "garantia", rotulo: "Garantia", ajuda: "Que segurança o cliente tem se algo não sair como esperado." },
  { nome: "conveniencia", rotulo: "Conveniência", ajuda: "O que torna a compra mais fácil e prática." },
  { nome: "servicos", rotulo: "Serviços", ajuda: "Atendimentos extras que acompanham o produto, como entrega e suporte." },
  { nome: "outros", rotulo: "Outros", ajuda: "Qualquer outro valor que o cliente reconheça no seu negócio." },
] as const

export const POSICOES_CONCORRENCIA: readonly OpcaoCampo[] = [
  { valor: "INFERIOR", rotulo: "Inferior à concorrência" },
  { valor: "IGUAL", rotulo: "Igual à concorrência" },
  { valor: "SUPERIOR", rotulo: "Superior à concorrência" },
]

export const POSICIONAMENTOS_PRECO: readonly OpcaoCampo[] = [
  { valor: "PRECO_PREMIUM", rotulo: "Preço premium (preço alto, qualidade alta)" },
  { valor: "ALTO_VALOR", rotulo: "Alto valor (preço médio, qualidade alta)" },
  { valor: "SUPER_VALOR", rotulo: "Super valor (preço baixo, qualidade alta)" },
  { valor: "PRECO_EXCESSIVO", rotulo: "Preço excessivo (preço alto, qualidade média)" },
  { valor: "PRECO_MEDIO", rotulo: "Preço médio (preço médio, qualidade média)" },
  { valor: "VALOR_BOM", rotulo: "Bom valor (preço baixo, qualidade média)" },
  { valor: "ASSALTO_AO_CLIENTE", rotulo: "Preço desproporcional (preço alto, qualidade baixa)" },
  { valor: "FALSA_ECONOMIA", rotulo: "Falsa economia (preço médio, qualidade baixa)" },
  { valor: "ECONOMIA", rotulo: "Economia (preço baixo, qualidade baixa)" },
]

export const CAMPOS_PRECO: readonly CampoDef[] = [
  { nome: "posicionamento", rotulo: "Posicionamento de preço", ajuda: "Combine o preço que pretende praticar com a qualidade que entrega.", tipo: "selecao", opcoes: POSICIONAMENTOS_PRECO },
  area("justificativa", "Justificativa do preço", "Explique por que esse preço faz sentido para o seu cliente."),
  area("condicoesPagamento", "Condições de pagamento", "Formas aceitas, como cartão de débito, cartão de crédito, cheque e fatura."),
  area("prazosPagamento", "Prazos de pagamento", "Por exemplo à vista, 30 dias, 30 e 60 dias ou parcelado sem entrada."),
  area("dadosCadastrais", "Dados cadastrais para aprovar crédito", "Informações exigidas de quem compra a prazo, como nome, telefone, tempo de residência e consulta a cadastros de inadimplência."),
]

export const CAMPOS_PROMOCAO: readonly CampoDef[] = [
  area("concursos", "Concursos e sorteios", "Ações que estimulam a participação do público."),
  area("liquidacoes", "Liquidações", "Quando e como serão feitas ofertas especiais."),
  area("cartoes", "Cartões de fidelidade", "Programas para incentivar a volta do cliente."),
  area("brindes", "Brindes", "Itens oferecidos para fortalecer a lembrança da marca."),
  area("eventos", "Eventos", "Feiras, degustações e encontros que aproximam o público."),
  area("parcerias", "Parcerias", "Negócios e entidades que podem divulgar a sua marca em conjunto."),
  area("outros", "Outras ações de promoção", "Outras ideias para atrair e manter clientes."),
]

export const CAMPOS_COMUNICACAO: readonly CampoDef[] = [
  area("objetivoMensagem", "Objetivo da mensagem", "O que o cliente deve entender e sentir ao receber a sua comunicação."),
  area("publico", "Público a atingir", "Quem você quer alcançar com cada mensagem."),
  area("panfletos", "Panfletos e cartazes", "Onde serão distribuídos e com que frequência."),
  area("internet", "Internet e redes sociais", "Quais canais digitais serão usados e como."),
  area("catalogos", "Catálogos", "Material de apresentação dos produtos e serviços."),
  area("radioTv", "Rádio e televisão", "Se haverá anúncios e em quais veículos."),
  area("outdoor", "Outdoor e placas", "Presença visual no ambiente externo."),
  area("revistaJornal", "Revistas e jornais", "Anúncios em publicações locais ou especializadas."),
  area("outros", "Outros meios", "Qualquer outro meio de comunicação previsto."),
]

export const CANAIS: readonly OpcaoCampo[] = [
  { valor: "ATACADO", rotulo: "Atacado" },
  { valor: "VAREJO_GERAL", rotulo: "Varejo geral" },
  { valor: "LOJA_PROPRIA", rotulo: "Loja própria" },
  { valor: "CATALOGO", rotulo: "Catálogo" },
  { valor: "FRANQUIAS", rotulo: "Franquias" },
  { valor: "REPRESENTANTES", rotulo: "Representantes" },
  { valor: "VAREJO_ESPECIALIZADO", rotulo: "Varejo especializado" },
  { valor: "INTERNET", rotulo: "Internet" },
  { valor: "TELEFONE", rotulo: "Telefone" },
  { valor: "OUTROS", rotulo: "Outros" },
]

export const CAMPOS_DISTRIBUICAO: readonly CampoDef[] = [
  area("outrosCanais", "Outros canais", "Descreva canais que não estão na lista acima."),
  area("contratoLocacao", "Contrato de locação", "Situação do ponto: prazo, valor e condições."),
  area("visibilidade", "Visibilidade do ponto", "Como o cliente enxerga o seu negócio de longe e de perto."),
  area("acessibilidade", "Acesso ao ponto", "Facilidade de chegar, estacionar e entrar."),
  area("fluxo", "Fluxo de pessoas", "Movimento de pessoas no entorno ao longo do dia."),
  area("concorrencia", "Concorrência próxima", "Quem está por perto e como isso afeta o seu negócio."),
  area("estrategiaDestaque", "Estratégia para se destacar", "O que fará o seu ponto ser percebido e lembrado."),
]

export const CAMPOS_FORCA_VENDAS: readonly CampoDef[] = [
  area("perfil", "Perfil dos vendedores", "Características desejadas para quem atende e vende."),
  area("organizacao", "Organização da equipe", "Como as vendas serão divididas e acompanhadas."),
  area("remuneracao", "Remuneração", "Salário, comissões e metas."),
  area("treinamentos", "Treinamentos", "Capacitações previstas para a equipe de vendas."),
  area("aptidoes", "Aptidões necessárias", "Habilidades essenciais para vender bem o seu produto."),
]
