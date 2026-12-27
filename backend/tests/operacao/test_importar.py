"""`migrar-json-para-sql.test.ts` portado, e o comando `importar`."""

import asyncio
import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from conftest import Con, SemVersao, tabela

from criarce.banco import Pool, com_conta
from criarce.erros import ErroOperacional
from criarce.operacao.__main__ import main
from criarce.operacao.copiar import Resultado
from criarce.operacao.importar import ids_do_diretorio, importar_planos, ler_arquivo
from criarce.planos.repositorio import gravar_plano
from criarce.planos.schema import Plano, plano_padrao, proxima_atualizacao, serializar
from criarce.portfolio import PORTFOLIO_PADRAO
from criarce.seguranca.chaves import Chaves, natural_key_hash
from criarce.seguranca.conta import abrir_conta

from .conftest import ANA, EMAIL, ENTIDADES, LEDGER


# O repositório em arquivo do TypeScript, só com o que os testes usam.
class Origem:
    def __init__(self, pasta: Path) -> None:
        self.pasta = pasta

    def gravar(self, plano: Plano, **campos: Any) -> Plano:
        (self.pasta / f"{plano.id}.json").write_text(json.dumps({**serializar(plano), **campos}), encoding="utf-8")
        return plano

    def criar(self, nome: str) -> Plano:
        return self.gravar(plano_padrao(nome))

    def salvar(self, plano_id: str, secao: str, dados: Any) -> Plano:
        atual = self.obter(plano_id)
        novo = {**serializar(atual), secao: dados, "atualizadoEm": proxima_atualizacao(atual.atualizadoEm)}
        return self.gravar(Plano.model_validate(novo))

    def obter(self, plano_id: str) -> Plano:
        plano = ler_arquivo(str(self.pasta), plano_id)
        assert plano
        return plano

    def dois_planos(self) -> list[str]:
        a, b = self.criar("A"), self.criar("B")
        self.salvar(a.id, "capa", {"empresa": "Empresa A"})
        self.salvar(b.id, "avaliacoes", {"mercado": "Bom"})
        return [a.id, b.id]


@pytest.fixture
def origem(tmp_path: Path) -> Origem:
    pasta = tmp_path / "planos"
    pasta.mkdir()
    return Origem(pasta)


async def importar(pool: Pool, chaves: Chaves, origem: Origem, *ids: str, usuario_id: Any = None) -> Resultado:
    async def obter(plano_id: str) -> Plano | None:
        return ler_arquivo(str(origem.pasta), plano_id)

    return await importar_planos(pool, chaves, ids or ids_do_diretorio(str(origem.pasta)), obter, usuario_id)


async def test_migra_os_planos_preservando_id_datas_e_conteudo(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    ids = origem.dois_planos()
    assert await importar(pool, chaves, origem) == Resultado(inseridos=2)
    for plano_id in ids:
        assert await sem_login.obter(plano_id) == origem.obter(plano_id)


async def test_rodar_duas_vezes_nao_duplica_nem_altera_nada(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    origem.dois_planos()
    await importar(pool, chaves, origem)
    assert await importar(pool, chaves, origem) == Resultado(ignorados=2)
    assert len(await sem_login.listar()) == 2


async def test_nao_sobrescreve_plano_editado_no_banco_depois_da_migracao(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    plano_id, _ = origem.dois_planos()
    await importar(pool, chaves, origem)
    editado = await sem_login.salvar_secao(plano_id, "capa", {"empresa": "Editada no banco"})
    assert await importar(pool, chaves, origem) == Resultado(ignorados=2)
    assert await sem_login.obter(plano_id) == editado


async def test_atualiza_o_plano_do_banco_quando_a_origem_e_mais_nova(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    plano_id, _ = origem.dois_planos()
    await importar(pool, chaves, origem)
    origem.salvar(plano_id, "capa", {"empresa": "Nova"})
    origem.salvar(plano_id, "avaliacoes", {"mercado": "Regular", "produto": "Ótimo"})
    assert await importar(pool, chaves, origem) == Resultado(atualizados=1, ignorados=1)
    assert await sem_login.obter(plano_id) == origem.obter(plano_id)


# Só o plano enviado para avaliação fica de fora, com o motivo.
async def test_copiar_respeita_a_pausa(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao, con: Con, pessoas: None
) -> None:
    enviado, livre = origem.dois_planos()
    await importar(pool, chaves, origem)
    await con.execute(
        "insert into entities.documento_envios"
        " (id, account_hash, equipe_id, tipo, entity_id, versao, natural_key_hash, enviado_por)"
        " select gen_random_uuid(), account_hash, gen_random_uuid(), 'plano', entity_id, 1, natural_key_hash, $1"
        " from entities.entity_registry where natural_key_hash = $2",
        ANA,
        natural_key_hash(chaves, "plano", enviado),
    )
    antes = await sem_login.obter(enviado)
    for plano_id in (enviado, livre):
        origem.salvar(plano_id, "capa", {"empresa": "Nova"})
    resultado = await importar(pool, chaves, origem)
    motivo = "Este documento está em avaliação. A edição volta quando o parecer chegar."
    assert resultado == Resultado(atualizados=1, falhas=[(enviado, motivo)])
    assert await sem_login.obter(enviado) == antes
    assert await sem_login.obter(livre) == origem.obter(livre)


async def test_nao_sobrescreve_plano_editado_no_banco_depois_da_edicao_ainda_nao_importada_da_origem(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    plano_id = origem.criar("A").id
    await importar(pool, chaves, origem)
    await asyncio.sleep(0.02)
    na_origem = origem.salvar(plano_id, "capa", {"empresa": "Origem"})
    await asyncio.sleep(0.02)
    no_banco = await sem_login.salvar_secao(plano_id, "capa", {"empresa": "Banco"})
    assert no_banco.atualizadoEm > na_origem.atualizadoEm
    assert await importar(pool, chaves, origem) == Resultado(ignorados=1)
    assert await sem_login.obter(plano_id) == no_banco


@pytest.mark.parametrize("adiante", [0, 1], ids=["igual", "mais novo"])
async def test_primeira_importacao_ignora_o_plano_que_ja_esta_no_banco(
    adiante: int, pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    plano = origem.criar("A")
    data = datetime.fromisoformat(plano.atualizadoEm) + timedelta(seconds=adiante)
    atualizado_em = data.isoformat(timespec="milliseconds").replace("+00:00", "Z")
    no_banco = plano.model_copy(update={"nome": "Do banco", "atualizadoEm": atualizado_em})
    conta = await abrir_conta(pool, chaves, None)
    async with com_conta(pool, conta.account_hash) as con:
        await gravar_plano(con, conta, chaves, no_banco, 201)
    assert await importar(pool, chaves, origem) == Resultado(ignorados=1)
    assert await sem_login.obter(plano.id) == no_banco


async def test_importar_um_plano_com_alias_grava_o_conteudo_no_canonico_que_mantem_o_id(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao, con: Con
) -> None:
    canonico = await sem_login.criar("Canônico")
    await asyncio.sleep(0.02)
    antigo = origem.criar("Antigo")
    (entidade,) = await tabela(con, ENTIDADES)
    await con.execute(
        "insert into entities.entity_aliases (account_hash, entity_type, alias_natural_key_hash, canonical_entity_id,"
        " reason) values ($1, 'plano', $2, $3, 'teste')",
        entidade["account_hash"],
        natural_key_hash(chaves, "plano", antigo.id),
        entidade["entity_id"],
    )
    assert await importar(pool, chaves, origem) == Resultado(atualizados=1)
    assert await sem_login.obter(canonico.id) == antigo.model_copy(update={"id": canonico.id})
    assert [e["status"] for e in await tabela(con, ENTIDADES)] == ["active"]


async def test_importar_para_a_conta_de_ana_nao_altera_a_conta_sem_login(
    pessoas: None, pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao, de_ana: SemVersao
) -> None:
    plano_id, _ = origem.dois_planos()
    await importar(pool, chaves, origem)
    antes = await sem_login.obter(plano_id)
    origem.salvar(plano_id, "capa", {"empresa": "Nova"})
    assert await importar(pool, chaves, origem, usuario_id=ANA) == Resultado(inseridos=2)
    assert await de_ana.obter(plano_id) == origem.obter(plano_id)
    assert await sem_login.obter(plano_id) == antes


async def test_cada_importacao_aceita_gera_uma_transacao_do_ator_system(
    pool: Pool, chaves: Chaves, origem: Origem, con: Con
) -> None:
    origem.dois_planos()
    await importar(pool, chaves, origem)
    gravadas = await tabela(con, LEDGER)
    assert len(gravadas) == 2
    for t in gravadas:
        campos = [t[c] for c in ("operation", "actor_type", "actor_id", "status")]
        assert campos == ["plano.importar", "system", "importacao", "committed"]
        # Com a chave da conta: um SHA-256 de id e data seria confirmável a partir de uma cópia do banco.
        assert t["idempotency_key"] == f"importar:{t['request_hash']}"


async def test_arquivo_corrompido_e_reportado_com_o_id_e_nao_impede_os_demais(
    pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    plano_id, _ = origem.dois_planos()
    (origem.pasta / "quebrado.json").write_text("{ nao e json", encoding="utf-8")
    (origem.pasta / "invalido.json").write_text(json.dumps({"id": "invalido", "nome": 1}), encoding="utf-8")
    r = await importar(pool, chaves, origem)
    assert (r.inseridos, r.atualizados, r.ignorados) == (2, 0, 0)
    # Nem o trecho do arquivo, nem o valor recusado.
    assert dict(r.falhas) == {
        "quebrado": "JsonInvalido",
        "invalido": "ValidationError: nome, criadoEm, atualizadoEm",
    }
    assert len(await sem_login.listar()) == 2
    assert await sem_login.obter(plano_id) == origem.obter(plano_id)
    assert await sem_login.obter("quebrado") is None


async def test_falha_em_avaliacoes_nao_mostra_as_chaves_que_sao_texto_livre(
    pool: Pool, chaves: Chaves, origem: Origem
) -> None:
    plano = origem.gravar(plano_padrao("A"), avaliacoes={"Maria, CPF 123": "Péssimo"})
    assert (await importar(pool, chaves, origem)).falhas == [(plano.id, "ValidationError: avaliacoes")]


@pytest.mark.parametrize("data", ["ontem", "", "2026-13-01", "9999-12-31T23:59:59-01:00"])
async def test_data_invalida_e_defeito_do_plano_e_nao_impede_os_demais(
    data: str, pool: Pool, chaves: Chaves, origem: Origem
) -> None:
    ruim, _ = origem.dois_planos()
    origem.gravar(origem.obter(ruim), criadoEm=data)
    assert await importar(pool, chaves, origem) == Resultado(inseridos=1, falhas=[(ruim, "data inválida")])


# Textos que o `new Date(...)` do JavaScript também aceita: a comparação com o banco é feita entre textos iguais.
@pytest.mark.parametrize(
    ("data", "normalizada"),
    [
        ("2026-05-02", "2026-05-02T00:00:00.000Z"),
        ("2026-05-02T10:00:00Z", "2026-05-02T10:00:00.000Z"),
        ("2026-05-02T07:00:00.1239-03:00", "2026-05-02T10:00:00.123Z"),
    ],
)
async def test_datas_sao_gravadas_no_formato_do_app(
    data: str, normalizada: str, pool: Pool, chaves: Chaves, origem: Origem, sem_login: SemVersao
) -> None:
    plano = origem.gravar(plano_padrao("A"), criadoEm=data, atualizadoEm=data)
    assert await importar(pool, chaves, origem) == Resultado(inseridos=1)
    lido = await sem_login.obter(plano.id)
    assert lido and (lido.criadoEm, lido.atualizadoEm) == (normalizada, normalizada)


async def test_id_invalido_ou_ausente_na_origem_e_falha_do_plano(pool: Pool, chaves: Chaves, origem: Origem) -> None:
    (origem.pasta / "a b.json").write_text("{}", encoding="utf-8")
    origem.gravar(plano_padrao("A").model_copy(update={"id": "bom"}), id="../fora")
    assert dict((await importar(pool, chaves, origem)).falhas) == {
        "a b": "plano não encontrado na origem",
        "bom": "id de plano inválido",
    }
    assert (await importar(pool, chaves, origem, "sumiu")).falhas == [("sumiu", "plano não encontrado na origem")]


async def test_perder_a_conexao_interrompe_a_copia_em_vez_de_contar_como_defeito_do_plano(
    pool: Pool, chaves: Chaves
) -> None:
    async def sem_banco(_: str) -> Plano | None:
        raise ConnectionResetError

    with pytest.raises(ConnectionResetError):
        await importar_planos(pool, chaves, ["p1"], sem_banco)


def test_diretorio_inexistente_lanca_erro_claro_em_vez_de_contagem_zero(tmp_path: Path) -> None:
    with pytest.raises(ErroOperacional, match=r"^Diretório de planos não encontrado.*ENOENT.*PLANS_DIR"):
        ids_do_diretorio(str(tmp_path / "nao-existe"))


async def test_comando_importa_para_a_pessoa_semeia_o_portfolio_e_sai_com_1_se_houver_falha(
    banco: str,
    con: Con,
    chaves: Chaves,
    pessoas: None,
    origem: Origem,
    de_ana: SemVersao,
    sem_login: SemVersao,
    pasta_de_chaves: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    async def rodar(*argumentos: str) -> tuple[int, str, str]:
        codigo = await asyncio.to_thread(main, ["importar", *argumentos])
        return codigo, *capsys.readouterr()

    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert await rodar() == (
        1,
        "",
        (
            "Importação interrompida: DATABASE_URL não definida. "
            "Defina a variável DATABASE_URL (exemplo de valor: postgres://usuario:senha@localhost:5432/criarce) "
            "e rode `npm run db:importar` (nos containers, `python -m criarce.operacao importar`).\n"
        ),
    )
    monkeypatch.setenv("DATABASE_URL", banco)
    monkeypatch.setenv("PLANS_DIR", str(origem.pasta))
    plano = origem.criar("A")
    # E-mail vazio é erro, e não ausência: os planos iriam para a conta errada.
    for email in ("", "ninguem@exemplo.com"):
        codigo, saida, erro = await rodar(email)
        assert (codigo, saida) == (1, "") and erro.startswith(
            "Importação interrompida: Nenhum usuário com esse e-mail."
        )
    assert await sem_login.listar() == []

    codigo, saida, erro = await rodar(f" {EMAIL.upper()} ")
    assert (codigo, erro) == (0, "")
    assert saida == (
        f"Migração a partir de {origem.pasta}: 1 inseridos, 0 atualizados, 0 ignorados, 0 com falha.\n"
        f"Portfólio da tela de entrada: {len(PORTFOLIO_PADRAO)} startups gravadas.\n"
    )
    assert await de_ana.obter(plano.id) == plano
    assert await sem_login.listar() == []

    (origem.pasta / "quebrado.json").write_text("{ nao e json", encoding="utf-8")
    codigo, saida, erro = await rodar()
    assert (codigo, erro) == (1, "Falha no plano quebrado: JsonInvalido\n")
    assert "1 inseridos" in saida and "startups gravadas" in saida
    assert await con.fetchval("select count(*) from startups_portfolio") == len(PORTFOLIO_PADRAO)

    (pasta_de_chaves / "mestra").unlink()
    codigo, _, erro = await rodar()
    assert codigo == 1 and erro.startswith("Importação interrompida: A chave mestra não corresponde")
