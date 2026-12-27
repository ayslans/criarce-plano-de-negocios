"""O schema em Pydantic decide como o Zod. Os casos vêm de `scripts/gerar-paridade.ts`."""

import base64
import re
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from criarce.documentos.textos import conferir_texto
from criarce.erros import CampoInvalido, JsonInvalido
from criarce.lista.pedido import Informado
from criarce.planos.completude import pendencias
from criarce.planos.schema import (
    SECOES,
    Plano,
    agora_iso,
    id_valido,
    ler_json,
    plano_padrao,
    proxima_atualizacao,
    resumo_do_plano,
    serializar,
)

PASTA = Path(__file__).parent / "paridade"
CASOS: Any = ler_json((PASTA / "planos.json").read_bytes())
CORPOS: Any = ler_json((PASTA / "json.json").read_bytes())
COMPLETUDE: Any = ler_json((PASTA / "completude.json").read_bytes())
TEXTOS: Any = ler_json((PASTA / "textos.json").read_bytes())
ITENS: Any = ler_json((PASTA / "lista.json").read_bytes())
DATA_ISO = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z")


def validar(secao: str, entrada: object) -> dict[str, Any]:
    if secao == "plano":
        return serializar(Plano.model_validate(entrada))
    return serializar(SECOES[secao].validate_python(entrada))


@pytest.mark.parametrize("caso", CASOS, ids=lambda c: c["nome"])
def test_paridade_com_o_zod(caso: dict[str, Any]) -> None:
    if not caso["valido"]:
        with pytest.raises(ValidationError):
            validar(caso["secao"], caso["entrada"])
        return
    # A igualdade de dicionários também confere a presença das chaves.
    assert validar(caso["secao"], caso["entrada"]) == caso["saida"]


@pytest.mark.parametrize("caso", COMPLETUDE, ids=lambda c: c["nome"])
def test_o_servidor_ve_as_mesmas_pendencias_que_a_tela(caso: dict[str, Any]) -> None:
    assert pendencias(Plano.model_validate(caso["entrada"])) == caso["pendencias"]


@pytest.mark.parametrize("caso", TEXTOS, ids=lambda c: c["nome"])
def test_o_tamanho_de_uma_secao_e_o_mesmo_na_tela_e_no_servidor(caso: dict[str, Any]) -> None:
    trecho = caso["trecho"]
    texto = trecho * caso["vezes"] if isinstance(trecho, str) else trecho
    if caso["valido"]:
        assert conferir_texto(texto) == texto
        return
    with pytest.raises(CampoInvalido, match="10.000 caracteres" if isinstance(texto, str) else "Pedido inválido"):
        conferir_texto(texto)


@pytest.mark.parametrize("caso", ITENS, ids=lambda c: c["nome"])
def test_o_item_da_lista_tem_os_mesmos_limites_na_tela_e_no_servidor(caso: dict[str, Any]) -> None:
    if caso["valido"]:
        assert Informado.model_validate(caso["entrada"]).model_dump() == caso["saida"]
        return
    with pytest.raises(ValidationError):
        Informado.model_validate(caso["entrada"])


@pytest.mark.parametrize("caso", CORPOS, ids=lambda c: c["nome"])
def test_ler_json_como_o_request_json(caso: dict[str, Any]) -> None:
    corpo = base64.b64decode(caso["corpo"])
    if not caso["valido"]:
        with pytest.raises(JsonInvalido):
            ler_json(corpo)
        return
    assert ler_json(corpo) == caso["saida"]


@pytest.mark.parametrize("corpo", ["", "{", "NaN", '{"taxa": Infinity}'])
def test_corpo_json_invalido(corpo: str) -> None:
    with pytest.raises(JsonInvalido):
        ler_json(corpo.encode())


@pytest.mark.parametrize("corpo", [b"[" * 1_000_000, b"[" * 1_000_000 + b"]" * 1_000_000, b'{"a":' * 100_000])
def test_aninhamento_profundo_nao_derruba_o_processo(corpo: bytes) -> None:
    with pytest.raises(JsonInvalido):
        ler_json(corpo)


def test_numero_enorme_vira_infinito_como_no_javascript_e_e_recusado() -> None:
    assert ler_json(b"1e400") == float("inf")
    assert ler_json(b"1" * 100_000) == float("inf")
    with pytest.raises(ValidationError):
        validar("financeiro", ler_json(b'{"indicadores": {"lucroDesejado": 1e400}}'))


def test_campo_de_outro_regime_fica_fora_em_vez_de_virar_nulo() -> None:
    regime = validar("financeiro", {"regimeTributario": {"tipo": "SIMPLES", "ocupacao": "x"}})["regimeTributario"]
    assert regime == {"tipo": "SIMPLES", "atividades": []}
    assert validar("avaliacoes", {}) == {}


def test_plano_padrao_e_o_do_typescript() -> None:
    esperado = next(c["saida"] for c in CASOS if c["nome"] == "plano padrão")
    plano = serializar(plano_padrao("Padaria"))
    assert plano["nome"] == "Padaria"
    assert plano["id"] != plano_padrao("Padaria").id
    assert plano["criadoEm"] == plano["atualizadoEm"] and DATA_ISO.fullmatch(plano["criadoEm"])
    assert plano["financeiro"]["dataInicio"] == date.today().isoformat()
    fixos = {campo: esperado[campo] for campo in ("id", "nome", "criadoEm", "atualizadoEm")}
    plano["financeiro"]["dataInicio"] = esperado["financeiro"]["dataInicio"]
    assert plano | fixos == esperado


@pytest.mark.parametrize(
    ("empresa", "nome"),
    [("", "Dado"), (" \u00a0\ufeff ", "Dado"), ("  Sensora 🚀  ", "Sensora 🚀"), ("\u0085", "\u0085")],
)
def test_resumo_usa_a_empresa_da_capa_ou_o_nome(empresa: str, nome: str) -> None:
    plano = plano_padrao("Dado")
    plano.capa.empresa = empresa
    assert resumo_do_plano(serializar(plano)) == {"id": plano.id, "nome": nome, "atualizadoEm": plano.atualizadoEm}


@pytest.mark.parametrize("plano_id", ["a", "A_1-b", "00000000-0000-4000-8000-000000000001"])
def test_id_valido(plano_id: str) -> None:
    assert id_valido(plano_id)


@pytest.mark.parametrize("plano_id", ["", "../x", "a.b", "a b", "a\n", "ação", "１"])
def test_id_invalido(plano_id: str) -> None:
    assert not id_valido(plano_id)


def test_agora_iso_tem_milissegundos_em_utc() -> None:
    agora = agora_iso()
    assert DATA_ISO.fullmatch(agora)
    assert abs((datetime.now(UTC) - datetime.fromisoformat(agora)).total_seconds()) < 5


@pytest.mark.parametrize(
    ("anterior", "proxima"),
    [
        ("2999-01-02T03:04:05.006Z", "2999-01-02T03:04:05.007Z"),
        ("2999-12-31T23:59:59.999Z", "3000-01-01T00:00:00.000Z"),
        # O último instante que o Python representa: não avança, mas também não volta ao relógio.
        ("9999-12-31T23:59:59.999Z", "9999-12-31T23:59:59.999Z"),
    ],
)
def test_proxima_atualizacao_vem_depois_da_anterior_adiante_do_relogio(anterior: str, proxima: str) -> None:
    assert proxima_atualizacao(anterior) == proxima


# As duas últimas saem do intervalo do Python ao passar para UTC; a sem fuso, no Windows, dá `OSError`.
@pytest.mark.parametrize(
    "anterior",
    [
        "2000-01-01T00:00:00.000Z",
        "",
        "não é data",
        "0001-01-01T00:00:00",
        "0001-01-01T00:00:00+01:00",
        "9999-12-31T23:59:59.999-01:00",
    ],
)
def test_proxima_atualizacao_usa_o_relogio(anterior: str) -> None:
    antes = agora_iso()
    assert antes <= proxima_atualizacao(anterior) <= agora_iso()
