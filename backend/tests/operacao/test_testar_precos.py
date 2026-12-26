import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any, Self

import httpx
import pytest

from criarce.operacao import __main__ as operacao
from criarce.operacao import testar_precos

CHAVES = {"OPENAI_API_KEY": "sk-ficticia-openai", "SERPER_API_KEY": "ficticia-serper"}
BUSCA = {"categoria": "Sensores", "atributos": [], "consultas": ["sensor"], "excluir": []}
OFERTA = {
    "title": "Sensor",
    "source": "Loja Exemplo",
    "link": "https://loja.example/a?rastreio=1",
    "price": "R$ 1.018,90",
}


class _FakeLLM:
    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    @property
    def chat(self) -> Any:
        return SimpleNamespace(completions=self)

    async def create(self, **pedido: Any) -> Any:
        escolha = "resultados" in pedido["messages"][1]["content"]
        conteudo = json.dumps({"escolhidos": [0]} if escolha else BUSCA)
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=conteudo))])


@pytest.fixture
def ambiente(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    monkeypatch.chdir(tmp_path)
    for nome, valor in CHAVES.items():
        monkeypatch.setenv(nome, valor)
    monkeypatch.setattr(testar_precos, "criar_cliente", lambda _: _FakeLLM())
    return tmp_path


def simular(monkeypatch: pytest.MonkeyPatch, *respostas: httpx.Response) -> None:
    fila = list(respostas)
    cliente = httpx.AsyncClient

    def responder(_: httpx.Request) -> httpx.Response:
        return fila.pop(0) if len(fila) > 1 else httpx.Response(fila[0].status_code, content=fila[0].content)

    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: cliente(transport=httpx.MockTransport(responder), **kw))


def test_mostra_loja_preco_e_site_e_guarda_as_respostas_sem_as_chaves(
    ambiente: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    simular(monkeypatch, httpx.Response(200, json={"shopping": [OFERTA], "credits": 2}))
    assert operacao.main(["testar-precos"]) == 0
    saida = capsys.readouterr()
    assert "R$ 1.018,90  Loja Exemplo  loja.example  Sensor" in saida.out
    assert "Campos de cada resultado: link, price, source, title. Créditos informados: 40." in saida.out
    arquivos = sorted((ambiente / "data/teste-precos").iterdir())
    # Uma pesquisa de preço e uma busca da loja por item.
    assert len(arquivos) == 20
    assert json.loads(arquivos[0].read_text("utf8"))["shopping"] == [OFERTA]
    tudo = saida.out + saida.err + "".join(a.read_text("utf8") for a in arquivos)
    assert not [chave for chave in CHAVES.values() if chave in tudo]


def test_uma_falha_nao_interrompe_os_outros_itens(
    ambiente: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    simular(monkeypatch, httpx.Response(429, text="SIGILO"), httpx.Response(200, json={"shopping": [OFERTA]}))
    assert operacao.main(["testar-precos"]) == 1
    saida = capsys.readouterr()
    assert saida.out.count("Loja Exemplo") == 9
    assert "Falha: FalhaDaPesquisa status 429" in saida.err
    assert "SIGILO" not in saida.out + saida.err


@pytest.mark.parametrize("faltando", CHAVES)
def test_sem_uma_das_chaves_diz_o_que_preencher(
    faltando: str, ambiente: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv(faltando, "")
    assert operacao.main(["testar-precos"]) == 1
    assert "Preencha OPENAI_API_KEY e SERPER_API_KEY no .env" in capsys.readouterr().err
    assert not (ambiente / "data").exists()
