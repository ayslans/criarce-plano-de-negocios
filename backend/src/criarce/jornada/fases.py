"""As 11 fases da jornada e o selo de cada uma. Os textos dos selos podem ser revistos pelo CriarCE só aqui."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Fase:
    numero: int
    titulo: str
    selo: str
    conquista: str
    # O tipo do documento cujo aceite conclui a fase. Sem ele, quem registra é o CriarCE.
    documento: str | None = None


FASES: tuple[Fase, ...] = (
    Fase(1, "Desenvolvimento de Hardware", "Fundamentos de Hardware", "Conheceu o caminho da concepção à fabricação."),
    Fase(
        2,
        "Descoberta do problema e do cliente",
        "Problema e Cliente",
        "Teve o Plano de Negócios aceito pela mentoria.",
        "plano",
    ),
    Fase(3, "Business Model Canvas", "Modelo de Negócio", "Organizou o modelo de negócio em um único quadro."),
    Fase(4, "Pesquisa e Benchmark", "Olhar de Mercado", "Comparou a solução com as que já existem."),
    Fase(5, "Levantamento de Requisitos", "Requisitos", "Registrou o que o produto precisa fazer.", "requisitos"),
    Fase(6, "Prova de Conceito", "Prova de Conceito", "Confirmou a viabilidade técnica com um protótipo."),
    Fase(7, "Design de Case e Mecânico", "Forma e Mecânica", "Desenvolveu a forma física do produto."),
    Fase(8, "Produto Mínimo Viável", "Produto Validado", "Validou a proposta de valor com quem vai usar."),
    Fase(9, "Propriedade Intelectual", "Inovação Protegida", "Cuidou da proteção do que desenvolveu."),
    Fase(
        10,
        "Retorno, fabricação e lançamento",
        "Pronto para Lançar",
        "Planejou viabilidade, montagem e entrada no mercado.",
    ),
    Fase(11, "DemoDay", "DemoDay", "Apresentou o produto à sociedade e a investidores."),
)
