import time

import pytest

from criarce.documentos.textos import SECOES
from criarce.ia.contexto import CATALOGO, DOCUMENTOS, montar_pedido, montar_pedido_do_documento
from criarce.ia.mascarar import mascarar
from criarce.planos.schema import Sumario, plano_padrao


@pytest.mark.parametrize(
    ("entrada", "saida"),
    [
        ("fale com ana@exemplo.com", "fale com [e-mail]"),
        ("Escreva para ana.souza+loja@vendas.exemplo.com.br.", "Escreva para [e-mail]."),
        ("CPF 123.456.789-09 e CNPJ 12.345.678/0001-95", "CPF [documento] e CNPJ [documento]"),
        ("CPF 12345678909, CNPJ 12345678000195", "CPF [documento], CNPJ [documento]"),
        ("CPF 123 456 789 09", "CPF [documento]"),
        ("CNPJ 12.ABC.345/01DE-35 ou 12ABC34501DE35", "CNPJ [documento] ou [documento]"),
        ("ligue (85) 99999-1234", "ligue [telefone]"),
        ("ligue 85 9 9999-1234 ou +55 85 3221-1234", "ligue [telefone] ou [telefone]"),
        ("WhatsApp 99999-1234, fixo 3221-1234", "WhatsApp [telefone], fixo [telefone]"),
        ("SAC 0800 123 4567", "SAC [telefone]"),
        ("custa R$ 1.200,50 por mês", "custa [valor] por mês"),
        ("Custa R$450.", "Custa [valor]."),
        ("entre R$ 500 a R$ 900, ou R$ 500 a 900", "entre [valor] a [valor], ou [valor]"),
        ("R$ 1,5 milhão e R$ 30 mil", "[valor] e [valor]"),
        ("investimos 30 mil reais", "investimos [valor]"),
        ("de 500 a 900 reais", "de [valor]"),
        ("2 milhões de reais", "[valor]"),
        ("Trinta e cinco mil reais", "[valor]"),
        ("dez reais e cinquenta centavos", "[valor] e [valor]"),
        ("220 sensores em 22 dias, desde 2024", "220 sensores em 22 dias, desde 2024"),
        (
            "plano 2024-2025, 40 m², 12 meses, 10% e 30 mil clientes",
            "plano 2024-2025, 40 m², 12 meses, 10% e 30 mil clientes",
        ),
        ("uma demanda real, com clientes reais", "uma demanda real, com clientes reais"),
    ],
)
def test_mascara(entrada: str, saida: str) -> None:
    assert mascarar(entrada) == saida


# A máscara roda no laço de eventos: um texto malicioso não pode prender a réplica.
@pytest.mark.parametrize("trecho", ["1", "1.", "a", "a@", "a.", "mil ", "mil e ", " ", "R$ ", "85 ", "(", "9", "A1"])
def test_mascara_e_rapida_em_textos_longos(trecho: str) -> None:
    inicio = time.perf_counter()
    mascarar(trecho * (60_000 // len(trecho)))
    assert time.perf_counter() - inicio < 1


def test_envia_so_secao_resumo_e_setor_ja_mascarados() -> None:
    sumario = Sumario(
        resumoNegocio="Sensores por R$ 450",
        setor="Indústria",
        dadosEmpresarios="SEGREDO-1",
        formaJuridica="SEGREDO-2",
        fontesRecursos="SEGREDO-3",
    )
    pedido = montar_pedido("promocao", {"promocao.brindes": ["Ligue 85 99999-1234"]}, sumario)

    assert pedido
    assert (pedido.secao, pedido.resumo, pedido.setor) == ("Promoção", "Sensores por [valor]", "Indústria")
    assert next(c for c in pedido.campos if c.id == "promocao.brindes").atual == ["Ligue [telefone]"]
    assert next(c for c in pedido.campos if c.id == "promocao.eventos").atual == []
    assert "SEGREDO" not in pedido.model_dump_json()


def test_campo_fora_do_catalogo_nao_entra_no_pedido() -> None:
    pedido = montar_pedido("forcaVendas", {"forcaVendas.remuneracao": ["SEGREDO"]}, Sumario(resumoNegocio="Sensores"))

    assert pedido
    assert "SEGREDO" not in pedido.model_dump_json()
    assert "remuneracao" not in pedido.model_dump_json()


def test_textos_da_tela_valem_no_sumario() -> None:
    gravado = Sumario(resumoNegocio="Antigo", setor="Comércio")

    pedido = montar_pedido("sumario", {"resumoNegocio": ["Novo"], "setor": ["Serviços"]}, gravado)

    assert pedido
    assert (pedido.resumo, pedido.setor) == ("Novo", "Serviços")


def test_sem_resumo_nao_ha_pedido() -> None:
    assert montar_pedido("promocao", {}, Sumario(resumoNegocio="  ")) is None
    assert montar_pedido("sumario", {"resumoNegocio": [""]}, Sumario(resumoNegocio="Apagado na tela")) is None


def test_textos_longos_e_listas_grandes_cabem_no_pedido() -> None:
    # O CPF fica no ponto do corte: mascarar depois de cortar deixaria parte dele passar.
    resumo = "a" * 3990 + " 123.456.789-09 fim"
    pedido = montar_pedido("forcas", {"forcas": ["", " ", *["b" * 5000] * 9]}, Sumario(resumoNegocio=resumo))

    assert pedido
    assert len(pedido.resumo) == 4000
    assert "123" not in pedido.resumo
    assert [len(texto) for texto in pedido.campos[0].atual] == [4000] * 5


def test_o_pedido_do_documento_leva_so_a_secao_o_resumo_e_o_setor_mascarados() -> None:
    sumario = Sumario(resumoNegocio="Sensores por R$ 450", setor="Indústria", dadosEmpresarios="SEGREDO")
    texto = "Ligue 85 99999-1234\nou escreva para ana@exemplo.com"
    pedido = montar_pedido_do_documento("requisitos", "objetivos", texto, sumario)

    assert pedido
    assert (pedido.secao, pedido.resumo, pedido.setor) == ("Objetivos", "Sensores por [valor]", "Indústria")
    (campo,) = pedido.campos
    assert (campo.id, campo.atual, campo.lista) == ("objetivos", ["Ligue [telefone]\nou escreva para [e-mail]"], False)
    assert (pedido.documento, pedido.maximo) == ("um documento de requisitos", 4000)
    assert "SEGREDO" not in pedido.model_dump_json()


def test_o_texto_do_documento_vai_inteiro_ate_o_limite_da_secao() -> None:
    sumario = Sumario(resumoNegocio="Sensores")
    for tamanho, enviado in ((9_000, 9_000), (10_000, 10_000), (12_000, 10_000)):
        pedido = montar_pedido_do_documento("levantamento", "dados", "b" * tamanho, sumario)
        assert pedido and [len(texto) for texto in pedido.campos[0].atual] == [enviado]


def test_o_catalogo_tem_as_secoes_dos_dois_documentos() -> None:
    assert {tipo: tuple(secoes) for tipo, secoes in DOCUMENTOS.items()} == SECOES
    for tipo, secoes in SECOES.items():
        for secao in secoes:
            assert montar_pedido_do_documento(tipo, secao, "", Sumario(resumoNegocio=" ")) is None
            pedido = montar_pedido_do_documento(tipo, secao, "", Sumario(resumoNegocio="Sensores"))
            assert pedido and pedido.campos[0].atual == [] and pedido.campos[0].orientacao


def test_todo_campo_do_catalogo_existe_no_plano() -> None:
    plano = plano_padrao("Teste").model_dump()

    assert len(CATALOGO) == 16
    for bloco in CATALOGO.values():
        for campo in bloco.campos:
            valor = plano[bloco.secao]
            for parte in campo.id.split("."):
                valor = valor[parte]
            assert valor == ([] if campo.lista else ""), campo.id


@pytest.mark.parametrize("bloco", CATALOGO)
def test_toda_secao_monta_um_pedido(bloco: str) -> None:
    pedido = montar_pedido(bloco, {}, Sumario(resumoNegocio="Sensores"))

    assert pedido
    assert [c.id for c in pedido.campos] == [c.id for c in CATALOGO[bloco].campos]
