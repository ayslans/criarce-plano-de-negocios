"""O plano de negócios, com as mesmas regras dos schemas Zod. A paridade é testada em `tests/paridade`."""

import json
import re
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, TypeAdapter, ValidationError

from criarce.erros import JsonInvalido
from criarce.seguranca.canonico import ESPACOS_JS

# `Number.MAX_SAFE_INTEGER`
_MAIOR_INTEIRO = 2**53 - 1


class _Modelo(BaseModel):
    # Campos desconhecidos são descartados, como no `z.object`. NaN e infinito não são números no Zod.
    model_config = ConfigDict(strict=True, extra="ignore", allow_inf_nan=False)


def _inteiro_do_javascript(valor: object) -> object:
    # No JavaScript `10.0` é o inteiro 10.
    return int(valor) if isinstance(valor, float) and valor.is_integer() else valor


Inteiro = Annotated[int, Field(ge=0, le=_MAIOR_INTEIRO), BeforeValidator(_inteiro_do_javascript)]
NaoNegativo = Annotated[float, Field(ge=0)]
Dinheiro = NaoNegativo
Fracao = Annotated[float, Field(ge=0, le=1)]
Percentual = Annotated[float, Field(ge=0, le=100)]
Avaliacao = Literal["Regular", "Bom", "Ótimo"]


class Capa(_Modelo):
    empresa: str = ""
    cliente: str = ""


class Sumario(_Modelo):
    resumoNegocio: str = ""
    dadosEmpresarios: str = ""
    setor: str = ""
    formaJuridica: str = ""
    fontesRecursos: str = ""


class Necessidades(_Modelo):
    necessidadesClientes: str = ""
    descricaoProdutoServico: str = ""
    cicloVida: Literal["INTRODUCAO", "CRESCIMENTO", "MATURIDADE", "DECLINIO"] | None = None


class Segmentacao(_Modelo):
    geografica: str = ""
    demografica: str = ""
    cultural: str = ""
    psicografica: str = ""
    organizacional: str = ""


class ConsumidoresPf(_Modelo):
    idade: str = ""
    perfilFamiliar: str = ""
    posicaoProfissional: str = ""
    poderAquisitivo: str = ""
    localResidenciaTrabalho: str = ""
    comoSeInforma: str = ""
    localCompra: str = ""
    importanciaConveniencia: str = ""
    beneficiosProcurados: str = ""
    precosPraticados: str = ""
    estrategiasComunicacao: str = ""
    criteriosDecisao: str = ""
    quemDecide: str = ""
    regularidadeCompra: str = ""
    gastoMedio: str = ""


class ConsumidoresPj(_Modelo):
    tamanhoEmpresa: str = ""
    posicaoMercado: str = ""
    situacaoFinanceira: str = ""
    frequenciaCompra: str = ""
    tomadorDecisao: str = ""
    beneficiosProcurados: str = ""
    criteriosDecisao: str = ""
    suporteTecnico: str = ""
    sazonalidadeGastoMedio: str = ""
    canalAtendimento: str = ""


class Consumidores(_Modelo):
    pf: ConsumidoresPf = Field(default_factory=ConsumidoresPf)
    pj: ConsumidoresPj = Field(default_factory=ConsumidoresPj)


class Fornecedor(_Modelo):
    produtoInsumo: str = ""
    fornecedores: str = ""
    periodicidadeCompra: str = ""
    volumesMinimos: str = ""
    condicoesPagamentoEntrega: str = ""
    outras: str = ""


class Concorrente(_Modelo):
    nome: str = ""
    tipo: Literal["DIRETO", "INDIRETO"] = "DIRETO"
    produtosServicos: str = ""
    pontosFortes: str = ""
    pontosFracos: str = ""


class Mercado(_Modelo):
    necessidades: Necessidades = Field(default_factory=Necessidades)
    segmentacao: Segmentacao = Field(default_factory=Segmentacao)
    consumidores: Consumidores = Field(default_factory=Consumidores)
    fornecedores: list[Fornecedor] = Field(default_factory=list, max_length=19)
    concorrentes: list[Concorrente] = Field(default_factory=list, max_length=10)


class Fofa(_Modelo):
    forcas: list[str] = Field(default_factory=list)
    fraquezas: list[str] = Field(default_factory=list)
    oportunidades: list[str] = Field(default_factory=list)
    ameacas: list[str] = Field(default_factory=list)


class ValorAoCliente(_Modelo):
    descricao: str = ""
    posicao: Literal["INFERIOR", "IGUAL", "SUPERIOR"] | None = None


class Produto(_Modelo):
    qualidade: ValorAoCliente = Field(default_factory=ValorAoCliente)
    imagem: ValorAoCliente = Field(default_factory=ValorAoCliente)
    inovacao: ValorAoCliente = Field(default_factory=ValorAoCliente)
    informacao: ValorAoCliente = Field(default_factory=ValorAoCliente)
    garantia: ValorAoCliente = Field(default_factory=ValorAoCliente)
    conveniencia: ValorAoCliente = Field(default_factory=ValorAoCliente)
    servicos: ValorAoCliente = Field(default_factory=ValorAoCliente)
    outros: ValorAoCliente = Field(default_factory=ValorAoCliente)


Posicionamento = Literal[
    "PRECO_PREMIUM",
    "ALTO_VALOR",
    "SUPER_VALOR",
    "PRECO_EXCESSIVO",
    "PRECO_MEDIO",
    "VALOR_BOM",
    "ASSALTO_AO_CLIENTE",
    "FALSA_ECONOMIA",
    "ECONOMIA",
]


class Preco(_Modelo):
    posicionamento: Posicionamento | None = None
    justificativa: str = ""
    condicoesPagamento: str = ""
    prazosPagamento: str = ""
    dadosCadastrais: str = ""


class Promocao(_Modelo):
    concursos: str = ""
    liquidacoes: str = ""
    cartoes: str = ""
    brindes: str = ""
    eventos: str = ""
    parcerias: str = ""
    outros: str = ""


class Comunicacao(_Modelo):
    objetivoMensagem: str = ""
    publico: str = ""
    panfletos: str = ""
    internet: str = ""
    catalogos: str = ""
    radioTv: str = ""
    outdoor: str = ""
    revistaJornal: str = ""
    outros: str = ""


Canal = Literal[
    "ATACADO",
    "VAREJO_GERAL",
    "LOJA_PROPRIA",
    "CATALOGO",
    "FRANQUIAS",
    "REPRESENTANTES",
    "VAREJO_ESPECIALIZADO",
    "INTERNET",
    "TELEFONE",
    "OUTROS",
]


class Distribuicao(_Modelo):
    canais: list[Canal] = Field(default_factory=list)
    outrosCanais: str = ""
    contratoLocacao: str = ""
    visibilidade: str = ""
    acessibilidade: str = ""
    fluxo: str = ""
    concorrencia: str = ""
    estrategiaDestaque: str = ""


class ForcaVendas(_Modelo):
    perfil: str = ""
    organizacao: str = ""
    remuneracao: str = ""
    treinamentos: str = ""
    aptidoes: str = ""


class Marketing(_Modelo):
    produto: Produto = Field(default_factory=Produto)
    preco: Preco = Field(default_factory=Preco)
    promocao: Promocao = Field(default_factory=Promocao)
    comunicacao: Comunicacao = Field(default_factory=Comunicacao)
    distribuicao: Distribuicao = Field(default_factory=Distribuicao)
    forcaVendas: ForcaVendas = Field(default_factory=ForcaVendas)


class Layout(_Modelo):
    fluxos: str = ""
    espacoUtil: str = ""
    disposicaoPostos: str = ""
    movimentacao: str = ""
    ambiente: str = ""
    conforto: str = ""
    areasRestritas: str = ""


class Operacional(_Modelo):
    capacidadeMaxima: str = ""
    volumeInicial: str = ""
    estoquesIniciais: str = ""
    funcoes: str = ""
    layout: Layout = Field(default_factory=Layout)


class Parecer(_Modelo):
    texto: str = ""


class ItemValor(_Modelo):
    descricao: str = ""
    valor: Dinheiro = 0


class ItemOutros(ItemValor):
    taxaDepreciacao: Fracao = 0


class Construcoes(_Modelo):
    taxaDepreciacao: Fracao = 0.04
    itens: list[ItemValor] = Field(default_factory=list, max_length=1)


class Maquinas(_Modelo):
    taxaDepreciacao: Fracao = 0.1
    itens: list[ItemValor] = Field(default_factory=list, max_length=10)


class Computadores(_Modelo):
    taxaDepreciacao: Fracao = 0.2
    itens: list[ItemValor] = Field(default_factory=list, max_length=10)


class TaxaFranquia(_Modelo):
    taxaDepreciacao: Fracao = 0
    itens: list[ItemValor] = Field(default_factory=list, max_length=1)


class Veiculos(_Modelo):
    taxaDepreciacao: Fracao = 0.2
    itens: list[ItemValor] = Field(default_factory=list, max_length=3)


class OutrosInvestimentos(_Modelo):
    itens: list[ItemOutros] = Field(default_factory=list, max_length=10)


class InvestimentoFixo(_Modelo):
    construcoes: Construcoes = Field(default_factory=Construcoes)
    maquinas: Maquinas = Field(default_factory=Maquinas)
    moveis: Maquinas = Field(default_factory=Maquinas)
    computadores: Computadores = Field(default_factory=Computadores)
    taxaFranquia: TaxaFranquia = Field(default_factory=TaxaFranquia)
    veiculos: Veiculos = Field(default_factory=Veiculos)
    outros: OutrosInvestimentos = Field(default_factory=OutrosInvestimentos)


class PrazosEstoques(_Modelo):
    percentualPrazoVenda: Percentual = 0
    diasPrazoVenda: Inteiro = 0
    percentualPrazoCompra: Percentual = 0
    diasPrazoCompra: Inteiro = 0
    diasEstoque: Inteiro = 0
    estoqueInicial: Dinheiro = 0


class ItemVenda(_Modelo):
    descricao: str = ""
    quantidade: NaoNegativo = 0
    custoUnitario: Dinheiro = 0
    preco: Dinheiro = 0


class Faturamento(_Modelo):
    produtos: list[ItemVenda] = Field(default_factory=list, max_length=101)
    servicos: list[ItemVenda] = Field(default_factory=list, max_length=64)


class Funcionario(_Modelo):
    cargo: str = ""
    quantidade: Inteiro = 0
    salario: Dinheiro = 0


class MaoDeObra(_Modelo):
    funcionarios: list[Funcionario] = Field(default_factory=list, max_length=11)
    aliquotaEncargos: Fracao | None = None
    proLabore: Dinheiro = 0
    aliquotaInssProLabore: Fracao = 0.11


class CustosFixos(_Modelo):
    agua: Dinheiro = 0
    luz: Dinheiro = 0
    telefone: Dinheiro = 0
    contador: Dinheiro = 0
    despesasVeiculos: Dinheiro = 0
    materialExpediente: Dinheiro = 0
    aluguel: Dinheiro = 0
    seguros: Dinheiro = 0
    propaganda: Dinheiro = 0
    manutencao: Dinheiro = 0
    condominio: Dinheiro = 0
    viagem: Dinheiro = 0
    servicosTerceiros: Dinheiro = 0
    onibusTaxisSelos: Dinheiro = 0
    outros: list[ItemValor] = Field(default_factory=list, max_length=35)


class Comissao(_Modelo):
    descricao: str = ""
    percentualFaturamento: Fracao = 0
    percentualComissao: Fracao = 0


class OutrosCustosVariaveis(_Modelo):
    comissoes: list[Comissao] = Field(default_factory=list, max_length=10)
    cartoes: list[Comissao] = Field(default_factory=list, max_length=8)
    inadimplencia: Fracao = 0.015
    outros: list[ItemValor] = Field(default_factory=list, max_length=10)


# Nomes exatos de Aliquotas!O3:O34 (lookup de Atividades).
AtividadeSimples = Literal[
    "Comércio",
    "Indústria",
    "Locação de bens Móveis",
    "creche, pré-escola e estabelecimento de ensino fundamental",
    "agência terceirizada de correios",
    "agência de viagem e turismo",
    "centro de formação de condutores de veículos automotores de transporte terrestre de passageiros e de carga",
    "agência lotérica",
    (
        "serviços de manutenção e reparação de automóveis, caminhões, ônibus, outros veículos pesados, tratores, "
        "máquinas e equipamentos agrícolas"
    ),
    "serviços de instalação, manutenção e reparação de acessórios para veículos automotores",
    "serviços de manutenção e reparação de motocicletas, motonetas e bicicletas",
    "serviços de instalação, manutenção e reparação de máquinas de escritório e de informática",
    (
        "serviços de reparos hidráulicos, elétricos, pintura e carpintaria em residências ou estabelecimentos civis ou "
        "empresariais, bem como manutenção e reparação de aparelhos eletrodomésticos"
    ),
    (
        "serviços de instalação e manutenção de aparelhos e sistemas de ar condicionado, refrigeração, ventilação, "
        "aquecimento e tratamento de ar em ambientes controlados"
    ),
    "veículos de comunicação, de radiodifusão sonora e de sons e imagens, e mídia externa",
    "construção de imóveis e obras de engenharia em geral, inclusive sob a forma de subempreitada",
    "transporte municipal de passageiros",
    "empresas montadoras de estandes para feiras",
    "escolas livres, de línguas estrangeiras, artes, cursos técnicos e gerenciais",
    "produção cultural e artística",
    "produção cinematográfica e de artes cênicas",
    "cumulativamente administração e locação de imóveis de terceiros",
    "academias de dança, de capoeira, de ioga e de artes marciais",
    "academias de atividades físicas, desportivas, de natação e escolas de esportes",
    (
        "elaboração de programas de computadores, inclusive jogos eletrônicos, desde que desenvolvidos em "
        "estabelecimento do optante"
    ),
    "licenciamento ou cessão de direito de uso de programas de computação",
    (
        "planejamento, confecção, manutenção e atualização de páginas eletrônicas, desde que realizados em "
        "estabelecimento do optante"
    ),
    "escritórios de serviços contábeis",
    "serviço de vigilância, limpeza ou conservação",
    "Transporte intermunicipal e interestadual de carga",
    "Outros Serviços - Não Vetados",
    "Ramo Vetado ao SuperSimples",
]


class Atividade(_Modelo):
    atividade: AtividadeSimples
    receitaMensal: Dinheiro = 0


class _Regime(_Modelo):
    atividades: list[Atividade] = Field(default_factory=list, max_length=12)


class Mei(_Regime):
    tipo: Literal["MEI"]
    ocupacao: str = ""


class Simples(_Regime):
    tipo: Literal["SIMPLES"]


class _PresumidoOuReal(_Regime):
    aliquotaIss: Fracao = 0.05
    icmsVendasSulSudeste: Dinheiro = 0
    icmsVendasNorteNordeste: Dinheiro = 0
    icmsComprasSulSudeste: Dinheiro = 0
    icmsComprasNorteNordeste: Dinheiro = 0


class Presumido(_PresumidoOuReal):
    tipo: Literal["PRESUMIDO"]


class Real(_PresumidoOuReal):
    tipo: Literal["REAL"]


RegimeTributario = Annotated[Mei | Simples | Presumido | Real, Field(discriminator="tipo")]


class FinanciamentoSimples(_Modelo):
    valor: Dinheiro = 0
    prazo: Inteiro = 0
    juros: Fracao = 0.0079
    tarifas: Dinheiro = 0


class FinanciamentoCarencia(FinanciamentoSimples):
    carencia: Inteiro = 0
    iof: Fracao = 0.015


class OutroFinanciamento(_Modelo):
    valor: Dinheiro = 0
    parcela: Dinheiro = 0


class Financiamentos(_Modelo):
    principal: FinanciamentoCarencia = Field(default_factory=FinanciamentoCarencia)
    fin2: FinanciamentoSimples = Field(default_factory=FinanciamentoSimples)
    fin3: FinanciamentoSimples = Field(default_factory=FinanciamentoSimples)
    outros: OutroFinanciamento = Field(default_factory=OutroFinanciamento)


_Doze = Field(min_length=12, max_length=12)


class AnoSazonal(_Modelo):
    estagio: Annotated[list[NaoNegativo | Literal["NA"]], _Doze] = Field(
        default_factory=lambda: list[float | Literal["NA"]]([1.0] * 12)
    )
    indice: Annotated[list[NaoNegativo], _Doze] = Field(
        default_factory=lambda: [0.5, 0.6, 0.7, 0.8, 0.9, 1, 0.7, 0.8, 0.9, 1, 1.1, 1.2]
    )
    variacaoCustoFixo: Annotated[float, Field(ge=-1)] = 0


class Sazonalidade(_Modelo):
    anos: list[AnoSazonal] = Field(default_factory=lambda: [AnoSazonal() for _ in range(5)], min_length=5, max_length=5)


class Indicadores(_Modelo):
    diasUteis: Annotated[int, Field(ge=1, le=31), BeforeValidator(_inteiro_do_javascript)] = 25
    tma: Fracao = 0.1135
    lucroDesejado: Dinheiro = 0
    acrescimoPreco: Fracao = 0.1
    descontoPolitica: Fracao = 0.1
    realizacaoPrevisto: list[NaoNegativo] = Field(
        default_factory=lambda: [0.05, 0.5, 1, 1.5], min_length=4, max_length=4
    )
    capitalGiro: Literal["CICLO_FINANCEIRO", "SALDO_BALANCO"] = "CICLO_FINANCEIRO"


class Financeiro(_Modelo):
    # `[0-9]`: o `\d` do Pydantic aceitaria dígitos de outros alfabetos. A data é a local, como na tela.
    dataInicio: str = Field(default_factory=lambda: date.today().isoformat(), pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    investimentoFixo: InvestimentoFixo = Field(default_factory=InvestimentoFixo)
    prazosEstoques: PrazosEstoques = Field(default_factory=PrazosEstoques)
    faturamento: Faturamento = Field(default_factory=Faturamento)
    maoDeObra: MaoDeObra = Field(default_factory=MaoDeObra)
    custosFixos: CustosFixos = Field(default_factory=CustosFixos)
    outrosCustosVariaveis: OutrosCustosVariaveis = Field(default_factory=OutrosCustosVariaveis)
    regimeTributario: RegimeTributario = Field(default_factory=lambda: Simples(tipo="SIMPLES"))
    financiamentos: Financiamentos = Field(default_factory=Financiamentos)
    sazonalidade: Sazonalidade = Field(default_factory=Sazonalidade)
    indicadores: Indicadores = Field(default_factory=Indicadores)


def _sem_proto(valor: object) -> object:
    # O `z.record` ignora a chave `__proto__`.
    if not isinstance(valor, dict):
        return valor
    return {chave: item for chave, item in valor.items() if chave != "__proto__"}


Avaliacoes = Annotated[dict[str, Avaliacao], BeforeValidator(_sem_proto)]


class Plano(_Modelo):
    id: str = Field(min_length=1)
    nome: str
    criadoEm: str
    atualizadoEm: str
    capa: Capa = Field(default_factory=Capa)
    sumario: Sumario = Field(default_factory=Sumario)
    mercado: Mercado = Field(default_factory=Mercado)
    fofa: Fofa = Field(default_factory=Fofa)
    marketing: Marketing = Field(default_factory=Marketing)
    operacional: Operacional = Field(default_factory=Operacional)
    financeiro: Financeiro = Field(default_factory=Financeiro)
    parecer: Parecer = Field(default_factory=Parecer)
    avaliacoes: Avaliacoes = Field(default_factory=dict)


# As chaves aceitas ao salvar uma seção: as seções do plano mais `avaliacoes`.
SECOES: dict[str, TypeAdapter[Any]] = {
    "capa": TypeAdapter(Capa),
    "sumario": TypeAdapter(Sumario),
    "mercado": TypeAdapter(Mercado),
    "fofa": TypeAdapter(Fofa),
    "marketing": TypeAdapter(Marketing),
    "operacional": TypeAdapter(Operacional),
    "financeiro": TypeAdapter(Financeiro),
    "parecer": TypeAdapter(Parecer),
    "avaliacoes": TypeAdapter(Avaliacoes, config=ConfigDict(strict=True)),
}


# As opções das uniões entram no caminho do erro do Pydantic, e não no do Zod. Nenhum campo tem estes nomes.
_OPCOES = {"MEI", "SIMPLES", "PRESUMIDO", "REAL", "constrained-float", "literal['NA']"}


# Só o caminho: a mensagem do Pydantic pode citar o valor recebido.
def campos_recusados(erro: ValidationError, secao: str = "") -> list[tuple[int | str, ...]]:
    fora = set() if secao == "avaliacoes" else _OPCOES
    caminhos = (tuple(p for p in e["loc"] if p not in fora) for e in erro.errors(include_input=False))
    return list(dict.fromkeys(caminhos))


def serializar(modelo: BaseModel | dict[str, Any]) -> dict[str, Any]:
    """Uma seção ou o plano validado, como o TypeScript o gravaria. `avaliacoes` já é um dict.

    Todo campo do schema tem valor: o que não se aplica (de outro regime) não existe no modelo, em vez de ser `None`.
    """
    return modelo.model_dump() if isinstance(modelo, BaseModel) else dict(modelo)


def _numero_do_javascript(texto: str) -> int | float:
    # Acima do inteiro seguro o `JSON.parse` arredonda, e um número enorme vira infinito.
    numero = float(texto)
    return int(texto) if abs(numero) <= _MAIOR_INTEIRO else numero


def _recusar_constante(nome: str) -> object:
    raise ValueError(nome)


def ler_json(corpo: bytes) -> object:
    """O `request.json()` das rotas atuais: o BOM inicial é descartado (o Node tira até dois) e UTF-8 inválido vira U+FFFD."""
    try:
        return json.loads(
            corpo.decode("utf-8-sig", "replace").removeprefix("\ufeff"),
            parse_int=_numero_do_javascript,
            parse_constant=_recusar_constante,
        )
    # shortcut: o Python desiste de aninhamentos de milhares de níveis, que o JavaScript aceitaria; nenhum plano os tem.
    except (ValueError, RecursionError):
        # Sem a causa: o erro do `json` guarda o corpo recebido.
        raise JsonInvalido from None


def resumo_do_plano(documento: dict[str, Any]) -> dict[str, str]:
    """Na lista, o plano aparece com o nome da empresa da capa; sem empresa, com o nome dado na criação."""
    nome = documento["capa"]["empresa"].strip(ESPACOS_JS) or documento["nome"]
    return {"id": documento["id"], "nome": nome, "atualizadoEm": documento["atualizadoEm"]}


def id_valido(plano_id: str) -> bool:
    return re.fullmatch(r"[a-zA-Z0-9_-]+", plano_id) is not None


_EPOCA = datetime(1970, 1, 1, tzinfo=UTC)
_MILISSEGUNDO = timedelta(milliseconds=1)
_ULTIMO_MS = (datetime.max.replace(tzinfo=UTC) - _EPOCA) // _MILISSEGUNDO


def iso(instante: datetime) -> str:
    return instante.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def agora_iso() -> str:
    return iso(datetime.now(UTC))


def proxima_atualizacao(anterior: str) -> str:
    """Sempre depois da anterior, mesmo com o plano adiante do relógio: importação e vínculo comparam estas datas."""
    try:
        ms_anterior = (datetime.fromisoformat(anterior).astimezone(UTC) - _EPOCA) // _MILISSEGUNDO
    # Fora do intervalo de datas do Python; sem fuso, o Windows responde com `OSError`.
    except (ValueError, OverflowError, OSError):
        ms_anterior = 0
    ms_agora = (datetime.now(UTC) - _EPOCA) // _MILISSEGUNDO
    # shortcut: no último milissegundo de 9999 a data não avança, porque o Python não representa a seguinte.
    return iso(_EPOCA + min(max(ms_agora, ms_anterior + 1), _ULTIMO_MS) * _MILISSEGUNDO)


def plano_padrao(nome: str, plano_id: str | None = None) -> Plano:
    agora = agora_iso()
    return Plano(id=plano_id or str(uuid.uuid4()), nome=nome, criadoEm=agora, atualizadoEm=agora)
