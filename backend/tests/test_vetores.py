"""Compatibilidade byte a byte com o backend em TypeScript, e a suíte portada dele."""

import asyncio
import base64
import errno
import hmac
import json
import os
import re
import sys
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pytest

from criarce.erros import ErroOperacional
from criarce.login.cripto import cifrar, decifrar, hash_token
from criarce.login.senhas_hash import hash_codigo, hash_senha, senha_confere
from criarce.seguranca.canonico import canonicalizar, hash_entidade, hash_requisicao
from criarce.seguranca.chaves import (
    Chaves,
    account_hash,
    criar_segredo,
    derivar_chaves,
    dir_chaves,
    impressao_da_chave,
    ler_mestra,
    ler_senha_do_app,
    natural_key_hash,
)
from criarce.seguranca.envelope import abrir, abrir_json, selar, selar_json

VETORES: Any = json.loads((Path(__file__).parent / "vetores" / "typescript.json").read_text(encoding="utf-8"))
CHAVES = derivar_chaves(bytes.fromhex(VETORES["mestra"]))
CHAVE = os.urandom(32)


def hmac_hex(chave: bytes, texto: str) -> str:
    return hmac.digest(chave, texto.encode(), "sha256").hex()


def adulterar(dados: bytes, posicao: int) -> bytes:
    return dados[:posicao] + bytes([dados[posicao] ^ 1]) + dados[posicao + 1 :]


# Vetores gerados pelo TypeScript


def test_reproduz_chaves_e_hashes() -> None:
    assert (CHAVES.hash.hex(), CHAVES.cifra.hex()) == (VETORES["chaves"]["hash"], VETORES["chaves"]["cifra"])
    assert impressao_da_chave(CHAVES) == VETORES["impressao"]
    conta, natural, token, codigo = (VETORES[nome] for nome in ("conta", "chaveNatural", "token", "codigo"))
    assert account_hash(CHAVES, conta["sujeito"]) == conta["hash"]
    assert natural_key_hash(CHAVES, natural["tipo"], natural["chave"]) == natural["hash"]
    assert hash_token(token["token"]) == token["hash"]
    assert hash_codigo(codigo["email"], codigo["codigo"], codigo["segredo"]) == codigo["hash"]


@pytest.mark.parametrize("caso", VETORES["canonicos"], ids=range(len(VETORES["canonicos"])))
def test_reproduz_forma_canonica(caso: dict[str, Any]) -> None:
    assert canonicalizar(caso["entrada"]) == caso["saida"]


def test_reproduz_hashes_de_pedido_e_entidade() -> None:
    pedido, entidade = VETORES["requisicao"], VETORES["entidade"]
    assert hash_requisicao(CHAVES.hash, pedido["operacao"], pedido["conteudo"]) == pedido["hash"]
    assert hash_entidade(CHAVES.hash, entidade["tipo"], entidade["conteudo"]) == entidade["hash"]


def test_abre_o_que_o_typescript_cifrou() -> None:
    envelope, plano, token, senha = (VETORES[n] for n in ("envelope", "envelopeJson", "tokenCifrado", "senha"))
    selado = base64.b64decode(envelope["selado"])
    assert abrir(selado, CHAVES.cifra, envelope["contexto"]).decode() == envelope["texto"]
    assert abrir_json(base64.b64decode(plano["selado"]), CHAVES.cifra, plano["contexto"]) == plano["valor"]
    assert decifrar(token["selado"], CHAVES.cifra) == token["texto"]
    assert asyncio.run(senha_confere(senha["senha"], senha["selado"]))


# Senha


def test_senha_grava_versao_sal_e_hash_e_confere() -> None:
    async def cenario() -> None:
        gravado = await hash_senha("ação 🔑 forte")
        assert re.fullmatch(r"scrypt-15-8-3:[A-Za-z0-9+/]{22}==:[A-Za-z0-9+/]{43}=", gravado)
        assert gravado != await hash_senha("ação 🔑 forte")
        assert await senha_confere("ação 🔑 forte", gravado)
        assert await senha_confere(unicodedata.normalize("NFD", "ação 🔑 forte"), gravado)
        assert not await senha_confere("ação 🔑 forte ", gravado)
        assert not await senha_confere("ação 🔑 forte", None)

    asyncio.run(cenario())


# chaves.test.ts


def test_dir_chaves_usa_chaves_dir_ou_data_chaves(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.delenv("CHAVES_DIR", raising=False)
    assert dir_chaves() == "data/chaves"
    monkeypatch.setenv("CHAVES_DIR", str(tmp_path))
    assert dir_chaves() == str(tmp_path)


def test_ler_mestra_devolve_none_sem_arquivo(tmp_path: Path) -> None:
    assert ler_mestra(tmp_path) is None
    assert ler_senha_do_app(tmp_path) is None


def test_criar_segredo_grava_uma_vez_e_repete_o_mesmo_valor(tmp_path: Path) -> None:
    pasta = tmp_path / "nova"
    valor = criar_segredo(pasta, "mestra")
    assert re.fullmatch(r"[0-9a-f]{64}", valor)
    assert (pasta / "mestra").read_bytes() == valor.encode()
    assert criar_segredo(pasta, "mestra") == valor
    assert ler_mestra(pasta) == bytes.fromhex(valor)
    assert os.listdir(pasta) == ["mestra"]
    if sys.platform != "win32":
        assert (pasta / "mestra").stat().st_mode & 0o777 == 0o600


def test_criar_segredo_leva_a_chave_ao_disco_antes_de_dar_o_nome_final(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    ordem: list[str] = []
    fsync, link = os.fsync, os.link
    monkeypatch.setattr(os, "fsync", lambda fd: (ordem.append("fsync"), fsync(fd))[1])
    monkeypatch.setattr(os, "link", lambda origem, destino: (ordem.append("link"), link(origem, destino))[1])
    criar_segredo(tmp_path, "mestra")
    assert ordem[:2] == ["fsync", "link"]


def test_criar_segredo_sincroniza_toda_pasta_criada_e_a_que_recebeu_a_primeira_delas(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    a, b, c = tmp_path / "a", tmp_path / "a" / "b", tmp_path / "a" / "b" / "c"
    abertas: list[Path] = []
    original = os.open

    def espiar(caminho: Any, flags: int, mode: int = 0o777) -> int:
        abertas.append(Path(caminho))
        return original(caminho, flags, mode)

    monkeypatch.setattr(os, "open", espiar)
    criar_segredo(c, "mestra")
    assert {c, b, a, tmp_path} <= set(abertas)


def test_gravacao_que_falha_nao_deixa_arquivo(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    def falhar(_: int) -> None:
        raise OSError(errno.ENOSPC, "disco cheio")

    monkeypatch.setattr(os, "fsync", falhar)
    with pytest.raises(OSError, match="disco cheio"):
        criar_segredo(tmp_path, "mestra")
    assert os.listdir(tmp_path) == []


def test_chamadas_concorrentes_convergem_para_um_valor(tmp_path: Path) -> None:
    with ThreadPoolExecutor(5) as executor:
        valores = list(executor.map(lambda _: criar_segredo(tmp_path, "senha-app"), range(5)))
    assert len(set(valores)) == 1
    assert ler_senha_do_app(tmp_path) == valores[0]


@pytest.mark.parametrize("ruim", [b"", b"segredo-vazado", b"ab" * 31, b"zz" * 32, b"\xff" * 64])
def test_conteudo_invalido_lanca_sem_citar_o_conteudo(tmp_path: Path, ruim: bytes) -> None:
    (tmp_path / "mestra").write_bytes(ruim)
    with pytest.raises(ErroOperacional, match=r"^Arquivo de chave inválido: mestra$"):
        ler_mestra(tmp_path)
    with pytest.raises(ErroOperacional, match=r"^Arquivo de chave inválido: mestra$"):
        criar_segredo(tmp_path, "mestra")


def test_aceita_bom_e_espacos_em_volta_como_o_typescript(tmp_path: Path) -> None:
    (tmp_path / "mestra").write_bytes(("\ufeff" + "ab" * 32 + "\r\n").encode())
    assert ler_mestra(tmp_path) == b"\xab" * 32


def test_arquivo_ilegivel_lanca_em_vez_de_devolver_none(tmp_path: Path) -> None:
    criar_segredo(tmp_path / "mestra", "mestra")  # "mestra" vira pasta, e a leitura falha sem ENOENT
    with pytest.raises(OSError):
        ler_mestra(tmp_path)


def test_separa_chave_de_hash_e_chave_de_cifra() -> None:
    mestra = os.urandom(32)
    chaves = derivar_chaves(mestra)
    assert chaves.hash.hex() == hmac_hex(mestra, "criarce|hash|v1")
    assert chaves.cifra.hex() == hmac_hex(mestra, "criarce|cifra|v1")
    assert chaves.hash != chaves.cifra
    assert repr(chaves) == "Chaves()"


def test_calcula_impressao_conta_e_chave_natural_com_a_chave_de_hash() -> None:
    chaves: Chaves = derivar_chaves(os.urandom(32))
    assert impressao_da_chave(chaves) == hmac_hex(chaves.hash, "v1|impressao")
    assert account_hash(chaves, "a") == hmac_hex(chaves.hash, "v1|conta|a")
    assert account_hash(chaves, "a") != account_hash(chaves, "b")
    assert natural_key_hash(chaves, "plano", "p1") == hmac_hex(chaves.hash, "v1|plano|p1")


# envelope.test.ts


def test_sela_e_abre_um_plano_em_json() -> None:
    plano = VETORES["envelopeJson"]["valor"]
    assert abrir_json(selar_json(plano, CHAVE, "plano:1"), CHAVE, "plano:1") == plano
    solto = {"t": "ação 😀 \ud800"}
    assert abrir_json(selar_json(solto, CHAVE, "c"), CHAVE, "c") == solto
    with pytest.raises(ValueError):
        selar_json({"n": float("nan")}, CHAVE, "c")


def test_guarda_iv_tag_e_dados_com_iv_novo_a_cada_vez() -> None:
    a = selar(b"segredo", CHAVE, "c")
    assert len(a) == 12 + 16 + len(b"segredo")
    assert a != selar(b"segredo", CHAVE, "c")
    assert abrir(a, CHAVE, "c") == b"segredo"


def test_recusa_contexto_chave_ou_byte_diferentes() -> None:
    selado = selar(b"segredo", CHAVE, "c")
    casos = [(selado, CHAVE, "outro"), (selado, os.urandom(32), "c")]
    casos += [(adulterar(selado, posicao), CHAVE, "c") for posicao in (0, 12, 28)]
    for envelope, chave, contexto in casos:
        with pytest.raises(Exception):  # noqa: B017
            abrir(envelope, chave, contexto)
    with pytest.raises(ValueError, match="Chave inválida"):
        selar(b"segredo", os.urandom(16), "c")


def test_recusa_envelope_menor_que_iv_e_tag() -> None:
    with pytest.raises(ValueError, match="Envelope inválido"):
        abrir(os.urandom(27), CHAVE, "c")


# canonico.test.ts


def test_ignora_a_ordem_das_chaves_mas_nao_a_das_listas() -> None:
    assert canonicalizar({"b": 1, "a": {"d": 2, "c": 3}}) == canonicalizar({"a": {"c": 3, "d": 2}, "b": 1})
    assert canonicalizar([1, 2]) != canonicalizar([2, 1])


def test_normaliza_espacos_e_unicode_nos_textos() -> None:
    assert canonicalizar("  a \t\n b ") == canonicalizar("a b")
    assert canonicalizar("e\u0301") == canonicalizar("\u00e9")


def test_escreve_numeros_com_10_casas_sem_aspas() -> None:
    assert canonicalizar(150) == "150.0000000000"
    assert canonicalizar(-0.0) == canonicalizar(0) == "0.0000000000"
    assert canonicalizar({"a": 1}) != canonicalizar({"a": "1"})
    assert canonicalizar([float("nan"), float("-inf"), 10**400, True]) == "[NaN,-Infinity,Infinity,true]"


# Python não tem undefined: o campo ausente fica de fora do dict, e None é o null.
def test_omite_campos_ausentes_e_mantem_a_posicao_nas_listas() -> None:
    assert canonicalizar([None, None]) == "[null,null]"
    assert canonicalizar({"a": None}) == '{"a":null}'


def test_ignora_metadados_de_envio_so_na_raiz() -> None:
    for campo in ("trace_id", "sent_at", "attempt_number", "user_agent"):
        assert canonicalizar({"a": 1, campo: "x"}) == canonicalizar({"a": 1})
        assert canonicalizar({"a": {campo: "x"}}) != canonicalizar({"a": {}})


def test_hash_requisicao_e_o_hmac_de_versao_operacao_e_conteudo() -> None:
    chave = b"\x01" * 32
    assert hash_requisicao(chave, "a", {"n": 1}) == hmac_hex(chave, 'v1|a|{"n":1.0000000000}')
    assert hash_requisicao(chave, "a", 1) != hash_requisicao(chave, "b", 1)


def test_hash_entidade_tem_prefixo_proprio_e_nunca_coincide_com_o_de_um_pedido() -> None:
    chave = b"\x01" * 32
    assert hash_entidade(chave, "a", {"n": 1}) == hmac_hex(chave, 'v1|entidade|a|{"n":1.0000000000}')
    assert hash_entidade(chave, "a", 1) != hash_requisicao(chave, "a", 1)


def test_chaves_diferentes_dao_hashes_diferentes_para_o_mesmo_conteudo() -> None:
    chave, outra = b"\x01" * 32, b"\x02" * 32
    assert hash_requisicao(chave, "a", 1) != hash_requisicao(outra, "a", 1)
    assert hash_entidade(chave, "a", 1) != hash_entidade(outra, "a", 1)


# cripto.test.ts


def test_cifra_com_iv_novo_a_cada_vez_e_decifra_de_volta() -> None:
    a = cifrar("token ção 😀", CHAVE)
    assert a != cifrar("token ção 😀", CHAVE)
    assert len(base64.b64decode(a.split(":")[0])) == 12
    assert decifrar(a, CHAVE) == "token ção 😀"


def test_recusa_conteudo_adulterado_e_chave_errada() -> None:
    iv, tag, dados = cifrar("token", CHAVE).split(":")
    outro = base64.b64encode(adulterar(base64.b64decode(dados), 0)).decode()
    with pytest.raises(Exception):  # noqa: B017
        decifrar(f"{iv}:{tag}:{outro}", CHAVE)
    with pytest.raises(Exception):  # noqa: B017
        decifrar(f"{iv}:{tag}:{dados}", os.urandom(32))


def test_recusa_formato_invalido_inclusive_tag_truncada() -> None:
    iv, tag, dados = cifrar("token", CHAVE).split(":")
    curta = base64.b64encode(base64.b64decode(tag)[:4]).decode()
    iv_longo = base64.b64encode(os.urandom(16)).decode()
    ruins = ["", f"{iv}:{tag}", f"{iv}:{tag}:{dados}:x", f"{iv}:{curta}:{dados}", f"{iv_longo}:{tag}:{dados}"]
    for ruim in [*ruins, f"a:{tag}:{dados}"]:
        with pytest.raises(ValueError, match="Conteúdo cifrado inválido"):
            decifrar(ruim, CHAVE)


def test_hash_token_e_o_sha_256_em_hex() -> None:
    assert hash_token("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
