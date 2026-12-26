import json
from types import SimpleNamespace
from typing import Any

import httpx
import pytest

from criarce.ia.sugestoes import RespostaInvalida
from criarce.lista.pedido import Informado, PedidoDePesquisa
from criarce.lista.pesquisa import pesquisar, preparar
from criarce.lista.serper import FalhaDaPesquisa

INFORMADO = Informado(
    item="Sensor de umidade do solo",
    quantidade=4321,
    especificacoes="Capacitivo, até R$ 25,00, dúvidas com ana@exemplo.com",
    referencia="https://loja.example/sensor?cliente=SIGILO",
)
BUSCA: dict[str, Any] = {
    "categoria": "Sensores",
    "atributos": ["capacitivo"],
    "consultas": ["sensor umidade solo v1.2", "sensor umidade solo"],
    "excluir": ["resistivo"],
}


class _FakeLLM:
    """Devolve uma resposta por chamada, na ordem."""

    def __init__(self, *respostas: Any) -> None:
        self._respostas = list(respostas)
        self.pedidos: list[dict[str, Any]] = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    async def _create(self, **kwargs: Any) -> Any:
        self.pedidos.append(kwargs)
        resposta = self._respostas.pop(0)
        conteudo = resposta if isinstance(resposta, str) else json.dumps(resposta)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=conteudo))])

    def enviado(self, n: int) -> dict[str, Any]:
        dados: dict[str, Any] = json.loads(self.pedidos[n]["messages"][1]["content"])
        return dados


def achado(loja: str, reais: int, produto: str = "Sensor capacitivo") -> dict[str, Any]:
    return {
        "title": produto,
        "source": loja,
        "link": f"https://{loja.lower()}.example/{reais}",
        "price": f"R$ {reais},00",
    }


class _FakeSerper:
    """Um resultado por consulta, na ordem."""

    def __init__(self, *paginas: Any, organicos: dict[str, Any] | None = None) -> None:
        self._paginas = list(paginas)
        self._organicos = organicos or {}
        self.consultas: list[str] = []
        self.buscas: list[str] = []
        self.http = httpx.AsyncClient(transport=httpx.MockTransport(self._responder))

    def _responder(self, pedido: httpx.Request) -> httpx.Response:
        consulta = json.loads(pedido.content)["q"]
        if pedido.url.path == "/search":
            self.buscas.append(consulta)
            return httpx.Response(200, json={"organic": self._organicos.get(consulta, [])})
        self.consultas.append(consulta)
        pagina = self._paginas.pop(0)
        return pagina if isinstance(pagina, httpx.Response) else httpx.Response(200, json={"shopping": pagina})


async def preparar_com(llm: _FakeLLM, informado: Informado = INFORMADO) -> PedidoDePesquisa:
    return await preparar(llm, "modelo-ficticio", "item-1", informado)  # type: ignore[arg-type]


async def pesquisar_com(llm: _FakeLLM, serper: _FakeSerper) -> Any:
    pedido = await preparar_com(_FakeLLM(BUSCA))
    return await pesquisar(llm, "modelo-ficticio", serper.http, "chave-ficticia", pedido, 7)  # type: ignore[arg-type]


def resumo(resultado: Any) -> list[tuple[str, int, str]]:
    return [(o.loja, o.precoCentavos, o.link) for o in resultado.ofertas]


async def test_a_primeira_camada_preenche_so_a_busca() -> None:
    llm = _FakeLLM(BUSCA)
    pedido = await preparar_com(llm)
    assert pedido.informado == INFORMADO
    assert pedido.busca.model_dump() == BUSCA
    assert (pedido.itemId, pedido.mercado.pais) == ("item-1", "br")
    enviado = llm.enviado(0)
    assert enviado == {
        "item": "Sensor de umidade do solo",
        "especificacoes": "Capacitivo, até [valor], dúvidas com [e-mail]",
        "link_ou_modelo": "https://loja.example/sensor",
    }
    assert "4321" not in json.dumps(llm.pedidos[0]["messages"])
    formato = llm.pedidos[0]["response_format"]["json_schema"]
    assert formato["strict"] and formato["schema"]["additionalProperties"] is False
    assert sorted(formato["schema"]["required"]) == sorted(BUSCA)
    assert llm.pedidos[0]["store"] is False


@pytest.mark.parametrize("codigo", ["MAX31855KASA01", "ESP32-WROOM-32", "HC-SR04", "74HC595N", "1N4007"])
async def test_codigos_de_componente_chegam_inteiros(codigo: str) -> None:
    llm = _FakeLLM({**BUSCA, "consultas": [f"módulo {codigo}"]})
    informado = Informado(item=f"Módulo {codigo}", quantidade=1, especificacoes=f"Como o {codigo}", referencia=codigo)
    pedido = await preparar_com(llm, informado)
    assert llm.enviado(0) == {
        "item": f"Módulo {codigo}",
        "especificacoes": f"Como o {codigo}",
        "link_ou_modelo": codigo,
    }
    assert pedido.busca.consultas == [f"módulo {codigo}"]


@pytest.mark.parametrize(
    "documento", ["12ABC34501DE35", "12.ABC.345/01DE-35", "12345678000195", "12.345.678/0001-95", "123.456.789-09"]
)
async def test_documento_de_empresa_ou_pessoa_continua_oculto(documento: str) -> None:
    llm = _FakeLLM(BUSCA)
    await preparar_com(llm, Informado(item="Sensor", quantidade=1, especificacoes=f"Para {documento}", referencia=""))
    assert llm.enviado(0)["especificacoes"] == "Para [documento]"


async def test_a_busca_da_ia_e_ajustada_aos_limites_e_sai_sem_dados_ocultados() -> None:
    llm = _FakeLLM(
        {
            "categoria": "c" * 90,
            "atributos": [f"atributo {n}" for n in range(12)] + ["atributo 1"],
            "consultas": [" ", "sensor [valor] ana@exemplo.com  solo", "sensor solo", "outra"],
            "excluir": ["resistivo", "resistivo"],
        }
    )
    busca = (await preparar_com(llm)).busca
    assert (len(busca.categoria), len(busca.atributos)) == (60, 8)
    assert (busca.consultas, busca.excluir) == (["sensor solo", "outra"], ["resistivo"])


@pytest.mark.parametrize(
    "resposta", ["SIGILO", "", {**BUSCA, "consultas": ["", "[valor]"]}, {**BUSCA, "loja": "SIGILO"}]
)
async def test_sem_uma_busca_valida_nao_ha_pedido(resposta: Any) -> None:
    with pytest.raises(RespostaInvalida) as erro:
        await preparar_com(_FakeLLM(resposta))
    assert "SIGILO" not in str(erro.value)


async def test_ofertas_copiadas_do_serper_uma_por_loja_e_as_tres_mais_baratas() -> None:
    pagina = [achado("Alfa", 30), achado("Beta", 20), achado("ALFA", 10), achado("Gama", 50), achado("Delta", 40)]
    serper = _FakeSerper(pagina)
    # Posições repetidas ou inexistentes não criam ofertas.
    llm = _FakeLLM({"escolhidos": [3, 0, 0, 1, 2, 4, 9, -1]})
    resultado = await pesquisar_com(llm, serper)
    assert resumo(resultado) == [
        ("ALFA", 1000, "https://alfa.example/10"),
        ("Beta", 2000, "https://beta.example/20"),
        ("Delta", 4000, "https://delta.example/40"),
    ]
    assert (resultado.situacao, resultado.itemId, resultado.pedidoVersao) == ("encontrado", "item-1", 7)
    assert serper.consultas == resultado.consultas == ["sensor umidade solo v1.2"]


async def test_so_as_ofertas_escolhidas_sao_levadas_a_loja() -> None:
    pagina = [achado("Alfa", 30), achado("Beta", 20), achado("Gama", 50), achado("Delta", 40)]
    na_loja = {"link": "https://www.beta.com.br/sensor", "title": "Sensor capacitivo"}
    serper = _FakeSerper(pagina, organicos={"Sensor capacitivo Beta": [na_loja]})
    resultado = await pesquisar_com(_FakeLLM({"escolhidos": [0, 1, 2, 3]}), serper)
    assert resumo(resultado) == [
        ("Beta", 2000, "https://www.beta.com.br/sensor"),
        ("Alfa", 3000, "https://alfa.example/30"),
        ("Delta", 4000, "https://delta.example/40"),
    ]
    assert sorted(serper.buscas) == ["Sensor capacitivo Alfa", "Sensor capacitivo Beta", "Sensor capacitivo Delta"]


async def test_a_escolha_nao_recebe_preco_link_nem_quantidade() -> None:
    llm = _FakeLLM({"escolhidos": [0, 1, 2]})
    pagina = [achado("Alfa", 777, "Sensor por R$ 777,00"), achado("Beta", 778), achado("Gama", 779)]
    await pesquisar_com(llm, _FakeSerper(pagina))
    assert llm.enviado(0)["resultados"][0] == {"posicao": 0, "produto": "Sensor por [valor]", "loja": "Alfa"}
    texto = json.dumps(llm.pedidos[0]["messages"])
    assert not [proibido for proibido in ("77", "alfa.example", "4321", "SIGILO", "exemplo.com") if proibido in texto]


async def test_a_segunda_consulta_completa_a_primeira() -> None:
    serper = _FakeSerper([achado("Alfa", 30), achado("Beta", 20)], [achado("alfa", 25), achado("Gama", 10)])
    resultado = await pesquisar_com(_FakeLLM({"escolhidos": [0, 1]}, {"escolhidos": [0, 1]}), serper)
    assert [(loja, preco) for loja, preco, _ in resumo(resultado)] == [("Gama", 1000), ("Beta", 2000), ("alfa", 2500)]
    assert serper.consultas == resultado.consultas == BUSCA["consultas"]


async def test_sem_resultado_nenhum_a_ia_nao_e_consultada() -> None:
    llm = _FakeLLM()
    resultado = await pesquisar_com(llm, _FakeSerper([], []))
    assert (resultado.situacao, resultado.ofertas, llm.pedidos) == ("sem_ofertas", [], [])


async def test_no_maximo_vinte_resultados_vao_a_ia() -> None:
    llm = _FakeLLM({"escolhidos": []}, {"escolhidos": []})
    resultado = await pesquisar_com(llm, _FakeSerper([achado(f"L{n}", n + 1) for n in range(30)], [achado("Alfa", 1)]))
    assert len(llm.enviado(0)["resultados"]) == 20
    assert resultado.situacao == "sem_ofertas"


async def test_falha_do_serper_e_resposta_invalida_da_escolha_chegam_a_quem_chamou() -> None:
    with pytest.raises(FalhaDaPesquisa):
        await pesquisar_com(_FakeLLM(), _FakeSerper(httpx.Response(429)))
    with pytest.raises(RespostaInvalida):
        await pesquisar_com(_FakeLLM({"escolhidos": ["a"]}), _FakeSerper([achado("Alfa", 1)]))
