"""`contrato-repositorio.ts` e `plan-repository-sql.test.ts` portados, e a compatibilidade com o que o TypeScript grava."""

import asyncio
import gzip
import hashlib
import json
from datetime import datetime, timedelta, tzinfo
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg
import pytest
from conftest import Con, formar_equipe, mudar_durante, sair_da_equipe, tabela
from conftest import SemVersao as RepositorioPlanos
from cryptography.exceptions import InvalidTag
from pydantic import ValidationError

from criarce.banco import Pool, com_conta
from criarce.erros import ChaveMestraError, Conflito, IdempotenciaError, PlanoNaoEncontrado
from criarce.login.sessoes import Acesso
from criarce.planos import schema
from criarce.planos.repositorio import gravar_plano
from criarce.planos.schema import Plano, plano_padrao, serializar
from criarce.seguranca.canonico import canonicalizar
from criarce.seguranca.chaves import Chaves, account_hash, derivar_chaves, impressao_da_chave, natural_key_hash
from criarce.seguranca.conta import (
    SEM_LOGIN,
    Conta,
    ContaMudou,
    abrir_conta,
    abrir_conta_da_equipe,
    abrir_conta_pessoal,
    na_conta_atual,
)
from criarce.seguranca.envelope import abrir_json, selar_json

ENTIDADES, VERSOES, LEDGER = "entities.entity_registry", "entities.entity_versions", "ledger.transactions"
USUARIO_ANA = UUID("0b8f6a52-6a0e-4c43-9a2c-0d9f1f0b7a11")
ANA, ANA2 = Acesso(USUARIO_ANA, "hash-ana-1"), Acesso(USUARIO_ANA, "hash-ana-2")
BIA = Acesso(UUID("4a1d3c0e-93b5-4d0f-8a53-6f1b8c1f2b22"), "hash-bia")
CHAVE, CHAVE2 = "chave-de-teste-0001", "chave-de-teste-0002"


@pytest.fixture
def repo(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves)


@pytest.fixture
def de_ana(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves, ANA)


@pytest.fixture
def de_bia(pool: Pool, chaves: Chaves) -> RepositorioPlanos:
    return RepositorioPlanos(pool, chaves, BIA)


async def obter(repo: RepositorioPlanos, plano_id: str) -> Plano:
    plano = await repo.obter(plano_id)
    assert plano
    return plano


async def ids(repo: RepositorioPlanos) -> list[str]:
    return [p["id"] for p in await repo.listar()]


# contrato-repositorio.ts


async def test_cria_e_obtem_um_plano(repo: RepositorioPlanos) -> None:
    criado = await repo.criar("Padaria")
    assert criado.nome == "Padaria"
    assert await repo.obter(criado.id) == criado


async def test_devolve_none_para_plano_inexistente_ou_id_invalido(repo: RepositorioPlanos) -> None:
    for plano_id in ("inexistente", "../segredo", "a/b"):
        assert await repo.obter(plano_id) is None


async def test_salva_uma_secao_e_atualiza_atualizado_em(repo: RepositorioPlanos) -> None:
    criado = await repo.criar("Padaria")
    salvo = await repo.salvar_secao(criado.id, "capa", {"empresa": "Padaria Sol"})
    assert salvo.capa.empresa == "Padaria Sol"
    assert salvo.atualizadoEm >= criado.atualizadoEm
    assert await repo.obter(criado.id) == salvo


async def test_cada_gravacao_avanca_atualizado_em_mesmo_no_mesmo_instante_ou_adiante_do_relogio(
    repo: RepositorioPlanos, monkeypatch: pytest.MonkeyPatch
) -> None:
    agora = datetime.fromisoformat("2026-12-22T12:00:00.500+00:00")

    class Relogio(datetime):
        @classmethod
        def now(cls, tz: tzinfo | None = None) -> Any:
            return agora.astimezone(tz)

    monkeypatch.setattr(schema, "datetime", Relogio)
    criado = await repo.criar("Futuro")
    datas = [criado.atualizadoEm, (await repo.salvar_secao(criado.id, "capa", {})).atualizadoEm]
    agora -= timedelta(seconds=1)
    datas.append((await repo.salvar_secao(criado.id, "capa", {})).atualizadoEm)
    assert datas == [f"2026-12-22T12:00:00.50{n}Z" for n in range(3)]


async def test_salva_as_avaliacoes_do_plano(repo: RepositorioPlanos) -> None:
    criado = await repo.criar("Padaria")
    await repo.salvar_secao(criado.id, "avaliacoes", {"capa.empresa": "Ótimo"})
    assert (await obter(repo, criado.id)).avaliacoes == {"capa.empresa": "Ótimo"}


async def test_rejeita_secao_invalida_e_plano_inexistente(repo: RepositorioPlanos) -> None:
    criado = await repo.criar("Padaria")
    with pytest.raises(ValidationError):
        await repo.salvar_secao(criado.id, "capa", {"empresa": 42})
    for plano_id in ("nao-existe", "../x"):
        with pytest.raises(PlanoNaoEncontrado, match="não encontrado"):
            await repo.salvar_secao(plano_id, "capa", {})


async def test_secao_invalida_nao_grava_nada(repo: RepositorioPlanos) -> None:
    criado = await repo.criar("Padaria")
    antes = await repo.salvar_secao(criado.id, "fofa", {"forcas": ["Marca forte"]})
    with pytest.raises(ValidationError):
        await repo.salvar_secao(criado.id, "fofa", {"forcas": "texto"})
    assert await repo.obter(criado.id) == antes
    assert antes.fofa.forcas == ["Marca forte"]


async def test_lista_planos_com_id_nome_e_atualizado_em(repo: RepositorioPlanos) -> None:
    a, b = await repo.criar("A"), await repo.criar("B")
    lista = await repo.listar()
    assert {p["id"]: p for p in lista} == {
        p.id: {"id": p.id, "nome": p.nome, "atualizadoEm": p.atualizadoEm} for p in (a, b)
    }


async def test_lista_o_plano_pelo_nome_da_empresa_ou_pelo_de_criacao(repo: RepositorioPlanos) -> None:
    com_empresa, sem_empresa = await repo.criar("Novo plano"), await repo.criar("Novo plano")
    await repo.salvar_secao(com_empresa.id, "capa", {"empresa": "  Jangada Robótica  "})
    nomes = {p["id"]: p["nome"] for p in await repo.listar()}
    assert nomes == {com_empresa.id: "Jangada Robótica", sem_empresa.id: "Novo plano"}


async def test_lista_do_mais_recente_para_o_mais_antigo(repo: RepositorioPlanos) -> None:
    a = await repo.criar("A")
    await repo.criar("B")
    await asyncio.sleep(0.02)
    await repo.salvar_secao(a.id, "capa", {"empresa": "A editado"})
    lista = await repo.listar()
    assert lista[0]["id"] == a.id
    datas = [p["atualizadoEm"] for p in lista]
    assert datas == sorted(datas, reverse=True)


# plan-repository-sql.test.ts


async def test_capa_e_sumario_salvos_ao_mesmo_tempo_nenhum_se_perde_e_fica_o_maior_horario(
    repo: RepositorioPlanos,
) -> None:
    criado = await repo.criar("A")
    salvos = await asyncio.gather(
        repo.salvar_secao(criado.id, "capa", {"empresa": "Empresa"}),
        repo.salvar_secao(criado.id, "sumario", {"setor": "Setor"}),
    )
    lido = await obter(repo, criado.id)
    maior = max(p.atualizadoEm for p in salvos)
    assert (lido.capa.empresa, lido.sumario.setor, lido.atualizadoEm) == ("Empresa", "Setor", maior)
    assert await repo.listar() == [{"id": criado.id, "nome": "Empresa", "atualizadoEm": maior}]


async def test_nome_empresa_e_conteudo_nao_aparecem_em_texto_claro_em_nenhuma_tabela_nova(
    repo: RepositorioPlanos, con: Con
) -> None:
    marca = "Marca-Sigilosa"
    criado = await repo.criar(f"{marca} nome")
    await repo.salvar_secao(criado.id, "capa", {"empresa": f"{marca} empresa"})
    await repo.salvar_secao(criado.id, "sumario", {"setor": f"{marca} setor"})
    with pytest.raises(PlanoNaoEncontrado):
        await repo.salvar_secao("nao-existe", "capa", {"empresa": marca})

    novas = await con.fetch(
        "select format('%I.%I', schemaname, tablename) from pg_tables"
        " where schemaname in ('security', 'entities', 'idempotency', 'ledger', 'audit')"
    )
    assert len(novas) == 11
    for (nome,) in novas:
        conteudo = str(await con.fetch(f"select to_jsonb(t)::text from {nome} t"))
        for forma in (marca, marca.encode().hex(), "TWFyY2EtU2lnaWxv"):
            assert forma not in conteudo
    assert [e["payload_jsonb"] for e in await tabela(con, ENTIDADES)] == [{"versaoSchema": 1}]


# A compressão já esconde o texto: só abrir o envelope prova que ele está cifrado.
async def test_sem_a_dek_da_conta_nenhum_envelope_abre(
    repo: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    criado = await repo.criar("Padaria")
    conta = await abrir_conta(pool, chaves, None)
    (entidade,) = await tabela(con, ENTIDADES)
    envelope, contexto = entidade["pii_envelope"], f"{conta.account_hash}|{entidade['natural_key_hash']}|1"
    assert abrir_json(envelope, conta.dek, contexto) == serializar(criado)
    with pytest.raises(InvalidTag):
        abrir_json(envelope, b"\x09" * 32, contexto)
    # Com e sem os 28 bytes de iv e tag.
    for inicio in (0, 28):
        with pytest.raises(gzip.BadGzipFile):
            gzip.decompress(envelope[inicio:])


async def test_envelope_da_versao_1_nao_abre_no_lugar_da_versao_2_no_registro_nem_no_historico(
    repo: RepositorioPlanos, con: Con
) -> None:
    criado = await repo.criar("Padaria")
    await repo.salvar_secao(criado.id, "capa", {"empresa": "Nova"}, CHAVE)
    await con.execute(f"update {ENTIDADES} set pii_envelope = (select pii_envelope from {VERSOES} where version = 1)")
    with pytest.raises(InvalidTag):
        await repo.obter(criado.id)
    with pytest.raises(InvalidTag):
        await repo.listar()
    # O histórico não aceita UPDATE: a cópia entra como versão 3, e o replay passa a apontar para ela.
    await con.execute(
        f"insert into {VERSOES} select account_hash, entity_id, 3, canonical_fingerprint, payload_jsonb, pii_envelope,"
        f" status_at_version, created_by_actor, created_at from {VERSOES} where version = 1"
    )
    await con.execute(
        "update idempotency.keys set response_body = response_body || '{\"versao\": 3}' where idempotency_key = $1",
        CHAVE,
    )
    with pytest.raises(InvalidTag):
        await repo.salvar_secao(criado.id, "capa", {"empresa": "Nova"}, CHAVE)


async def test_criar_duas_vezes_com_a_mesma_chave_devolve_o_mesmo_plano_e_lista_so_um(repo: RepositorioPlanos) -> None:
    a, b = await asyncio.gather(repo.criar("Padaria", CHAVE), repo.criar("Padaria", CHAVE))
    assert a == b == await repo.criar("Padaria", CHAVE)
    assert await ids(repo) == [a.id]


async def test_nomes_iguais_com_chaves_diferentes_criam_dois_planos(repo: RepositorioPlanos) -> None:
    await repo.criar("Padaria", CHAVE)
    await repo.criar("Padaria", CHAVE2)
    assert [p["nome"] for p in await repo.listar()] == ["Padaria", "Padaria"]


async def test_mesma_chave_com_outro_conteudo_lanca_idempotencia_error_409_e_nao_grava(
    repo: RepositorioPlanos,
) -> None:
    await repo.criar("Padaria", CHAVE)
    with pytest.raises(IdempotenciaError) as erro:
        await repo.criar("Oficina", CHAVE)
    assert (erro.value.status, erro.value.esperar_s) == (409, None)
    assert len(await repo.listar()) == 1


async def test_replay_de_uma_gravacao_antiga_devolve_a_resposta_daquela_versao(repo: RepositorioPlanos) -> None:
    plano_id = (await repo.criar("Padaria")).id
    primeira = await repo.salvar_secao(plano_id, "capa", {"empresa": "Primeira"}, CHAVE)
    segunda = await repo.salvar_secao(plano_id, "capa", {"empresa": "Segunda"}, CHAVE2)
    assert await repo.salvar_secao(plano_id, "capa", {"empresa": "Primeira"}, CHAVE) == primeira
    assert await repo.obter(plano_id) == segunda


async def test_replay_de_um_plano_nao_encontrado_continua_nao_encontrado(repo: RepositorioPlanos) -> None:
    for _ in range(2):
        with pytest.raises(PlanoNaoEncontrado):
            await repo.salvar_secao("nao-existe", "capa", {}, CHAVE)


async def test_alias_leva_o_id_antigo_ao_plano_canonico_em_obter_e_salvar_secao(
    repo: RepositorioPlanos, chaves: Chaves, con: Con
) -> None:
    canonico, antigo = await repo.criar("Canônico"), await repo.criar("Antigo")

    async def entidade_de(plano_id: str) -> Any:
        natural = natural_key_hash(chaves, "plano", plano_id)
        return await con.fetchrow(f"select * from {ENTIDADES} where natural_key_hash = $1", natural)

    destino, origem = await entidade_de(canonico.id), await entidade_de(antigo.id)
    await con.execute(
        f"update {ENTIDADES} set status = 'superseded', superseded_by_entity_id = $1 where entity_id = $2",
        destino["entity_id"],
        origem["entity_id"],
    )
    await con.execute(
        "insert into entities.entity_aliases (account_hash, entity_type, alias_natural_key_hash, canonical_entity_id,"
        " reason) values ($1, 'plano', $2, $3, 'teste')",
        origem["account_hash"],
        origem["natural_key_hash"],
        destino["entity_id"],
    )
    assert await repo.obter(antigo.id) == canonico
    salvo = await repo.salvar_secao(antigo.id, "capa", {"empresa": "Nova"})
    assert (salvo.id, salvo.capa.empresa) == (canonico.id, "Nova")
    assert await repo.obter(canonico.id) == salvo
    assert await ids(repo) == [canonico.id]
    assert (await entidade_de(canonico.id))["current_version"] == 2


async def test_plano_removido_nao_e_listado_obtido_nem_alterado(repo: RepositorioPlanos, con: Con) -> None:
    criado = await repo.criar("Removido")
    await con.execute(f"update {ENTIDADES} set status = 'tombstoned', tombstone_reason = 'teste'")
    assert await repo.listar() == []
    assert await repo.obter(criado.id) is None
    with pytest.raises(PlanoNaoEncontrado):
        await repo.salvar_secao(criado.id, "capa", {})


async def test_chave_mestra_diferente_da_do_banco_lanca_em_listar_sem_lista_vazia(
    repo: RepositorioPlanos, pool: Pool
) -> None:
    await repo.criar("Padaria")
    com_outra = RepositorioPlanos(pool, derivar_chaves(b"\x02" * 32))
    with pytest.raises(ChaveMestraError):
        await com_outra.listar()
    with pytest.raises(ChaveMestraError):
        await com_outra.criar("Outro")


async def test_plano_gravado_antes_de_existir_a_secao_marketing_recebe_os_padroes_do_schema(
    repo: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    criado = await repo.criar("Antigo")
    conta = await abrir_conta(pool, chaves, None)
    (entidade,) = await tabela(con, ENTIDADES)
    sem_marketing = {campo: valor for campo, valor in serializar(criado).items() if campo != "marketing"}
    contexto = f"{conta.account_hash}|{entidade['natural_key_hash']}|1"
    await con.execute(f"update {ENTIDADES} set pii_envelope = $1", selar_json(sem_marketing, conta.dek, contexto))
    assert await repo.obter(criado.id) == criado


# No lugar da equivalência com o repositório em arquivo, que não existe aqui: todas as seções voltam como foram.
async def test_obter_de_um_plano_completo_devolve_todas_as_secoes_salvas(repo: RepositorioPlanos) -> None:
    criado = await repo.criar("Padaria")
    padrao = serializar(criado)
    secoes: dict[str, Any] = {
        "capa": {"empresa": "Padaria Sol", "cliente": "Maria"},
        "sumario": {**padrao["sumario"], "setor": "Alimentação"},
        "mercado": padrao["mercado"],
        "fofa": {**padrao["fofa"], "forcas": ["Marca forte", "Ponto central"]},
        "marketing": padrao["marketing"],
        "operacional": padrao["operacional"],
        "financeiro": padrao["financeiro"],
        "parecer": {"texto": "Viável com ressalvas."},
        "avaliacoes": {"sumario": "Bom", "financeiro/investimentos": "Ótimo"},
    }
    for secao, dados in secoes.items():
        await repo.salvar_secao(criado.id, secao, dados)
    lido = serializar(await obter(repo, criado.id))
    assert lido == {**padrao, **secoes, "atualizadoEm": lido["atualizadoEm"]}


# planos por usuário


async def test_cada_usuario_so_lista_abre_e_altera_os_proprios_planos(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos
) -> None:
    plano = await de_ana.criar("Da Ana")
    assert await de_bia.listar() == []
    assert await de_bia.obter(plano.id) is None
    with pytest.raises(PlanoNaoEncontrado):
        await de_bia.salvar_secao(plano.id, "capa", {})
    assert await ids(de_ana) == [plano.id]


async def test_gravacao_recusada_de_outro_usuario_nao_muda_secao_avaliacoes_nem_horario(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, repo: RepositorioPlanos
) -> None:
    plano_id = (await de_ana.criar("Da Ana")).id
    antes = await de_ana.salvar_secao(plano_id, "avaliacoes", {"mercado": "Bom"})
    for intruso in (de_bia, repo):
        for secao, dados in (("capa", {"empresa": "Invadida"}), ("avaliacoes", {})):
            with pytest.raises(PlanoNaoEncontrado):
                await intruso.salvar_secao(plano_id, secao, dados)
    assert await de_ana.obter(plano_id) == antes


async def test_plano_sem_dono_nao_aparece_para_quem_entrou(repo: RepositorioPlanos, de_ana: RepositorioPlanos) -> None:
    antigo = await repo.criar("Antigo")
    assert await de_ana.obter(antigo.id) is None
    assert await de_ana.listar() == []
    with pytest.raises(PlanoNaoEncontrado):
        await de_ana.salvar_secao(antigo.id, "capa", {})


async def test_sem_usuario_enxerga_so_os_planos_sem_dono(repo: RepositorioPlanos, de_ana: RepositorioPlanos) -> None:
    da_ana, antigo = await de_ana.criar("Da Ana"), await repo.criar("Antigo")
    assert await ids(repo) == [antigo.id]
    assert await repo.obter(da_ana.id) is None


async def test_criar_grava_o_plano_na_conta_de_quem_criou(de_ana: RepositorioPlanos, chaves: Chaves, con: Con) -> None:
    await de_ana.criar("Da Ana")
    contas = [e["account_hash"] for e in await tabela(con, ENTIDADES)]
    assert contas == [account_hash(chaves, str(USUARIO_ANA))]


async def test_cada_gravacao_cria_uma_versao_e_uma_transacao_com_o_hash_da_sessao_que_a_fez(
    de_ana: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    plano_id = (await de_ana.criar("Da Ana")).id
    depois = RepositorioPlanos(pool, chaves, ANA2)
    assert await ids(depois) == [plano_id]
    await depois.salvar_secao(plano_id, "capa", {"empresa": "Nova"})
    await de_ana.salvar_secao(plano_id, "avaliacoes", {"mercado": "Bom"})
    historico = await tabela(con, LEDGER)
    campos = ("operation", "actor_type", "actor_id", "status", "payload_delta")
    assert [tuple(t[c] for c in campos) for t in historico] == [
        ("plano.criar", "user", ANA.sessao_hash, "committed", {}),
        ("plano.salvar_secao", "user", ANA2.sessao_hash, "committed", {"secao": "capa"}),
        ("plano.salvar_secao", "user", ANA.sessao_hash, "committed", {"secao": "avaliacoes"}),
    ]
    versoes = await tabela(con, VERSOES)
    atores = [ANA.sessao_hash, ANA2.sessao_hash, ANA.sessao_hash]
    assert [(v["version"], v["created_by_actor"]) for v in versoes] == list(zip((1, 2, 3), atores, strict=True))
    impressoes = [v["canonical_fingerprint"] for v in versoes]
    assert [t["after_state_hash"] for t in historico] == impressoes
    assert [t["before_state_hash"] for t in historico] == [None, *impressoes[:2]]


async def test_plano_de_outra_conta_deixa_transacao_rejected_na_conta_de_quem_tentou(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, chaves: Chaves, con: Con
) -> None:
    plano_id = (await de_ana.criar("Da Ana")).id
    with pytest.raises(PlanoNaoEncontrado):
        await de_bia.salvar_secao(plano_id, "capa", {})
    _, recusada = await tabela(con, LEDGER)
    assert recusada["account_hash"] == account_hash(chaves, str(BIA.usuario_id))
    assert (recusada["status"], recusada["actor_id"], recusada["entity_id"]) == ("rejected", BIA.sessao_hash, None)
    assert len(await tabela(con, VERSOES)) == 1


async def test_o_mesmo_conteudo_em_duas_contas_tem_hashes_diferentes_e_nenhum_e_o_sha256_puro(
    pool: Pool, chaves: Chaves, con: Con
) -> None:
    plano = plano_padrao("Padaria")
    for acesso in (ANA, BIA):
        await RepositorioPlanos(pool, chaves, acesso).criar("Padaria")
        conta = await abrir_conta(pool, chaves, acesso)
        await con.execute(f"update {ENTIDADES} set status = 'tombstoned' where account_hash = $1", conta.account_hash)
        async with com_conta(pool, conta.account_hash) as tx:
            await gravar_plano(tx, conta, chaves, plano, 201)

    def sha256(entrada: str) -> str:
        return hashlib.sha256(entrada.encode()).hexdigest()

    pedidos = {t["request_hash"] for t in await tabela(con, LEDGER)}
    impressoes = {e["canonical_fingerprint"] for e in await tabela(con, ENTIDADES) if e["status"] == "active"}
    assert len(pedidos) == len(impressoes) == 2
    assert sha256(f"v1|plano.criar|{canonicalizar({'nome': 'Padaria'})}") not in pedidos
    sem_datas = {k: v for k, v in serializar(plano).items() if k not in ("criadoEm", "atualizadoEm")}
    for prefixo in ("v1|plano|", "v1|entidade|plano|"):
        assert sha256(prefixo + canonicalizar(sem_datas)) not in impressoes


async def test_secao_invalida_nao_abre_transacao_no_ledger(de_ana: RepositorioPlanos, con: Con) -> None:
    plano_id = (await de_ana.criar("Da Ana")).id
    with pytest.raises(ValidationError):
        await de_ana.salvar_secao(plano_id, "capa", {"empresa": 42})
    assert len(await tabela(con, LEDGER)) == 1


async def test_recusar_deixa_auditoria_denied_na_conta_de_quem_pediu(
    de_ana: RepositorioPlanos, chaves: Chaves, con: Con
) -> None:
    await de_ana.recusar("plano.criar", "corpo_invalido", CHAVE)
    (linha,) = await tabela(con, "audit.agent_action_log")
    campos = ("account_hash", "action_name", "outcome", "idempotency_key", "metadata")
    conta = account_hash(chaves, str(USUARIO_ANA))
    assert tuple(linha[c] for c in campos) == (conta, "plano.criar", "denied", CHAVE, {"motivo": "corpo_invalido"})


async def test_se_o_registro_falhar_a_alteracao_e_desfeita(
    de_ana: RepositorioPlanos, pool: Pool, chaves: Chaves
) -> None:
    criado = await de_ana.criar("Da Ana")
    # O Postgres recusa o byte nulo no ator da versão e da transação.
    sem_registro = RepositorioPlanos(pool, chaves, Acesso(USUARIO_ANA, "\0"))
    with pytest.raises(asyncpg.CharacterNotInRepertoireError):
        await sem_registro.salvar_secao(criado.id, "capa", {"empresa": "Nova"})
    with pytest.raises(asyncpg.CharacterNotInRepertoireError):
        await sem_registro.criar("Outro")
    assert await de_ana.obter(criado.id) == criado
    assert len(await de_ana.listar()) == 1


async def test_com_o_login_desativado_o_ator_e_system_e_sem_login(repo: RepositorioPlanos, con: Con) -> None:
    plano_id = (await repo.criar("Local")).id
    assert (await repo.salvar_secao(plano_id, "capa", {"empresa": "Nova"})).capa.empresa == "Nova"
    atores = [(t["actor_type"], t["actor_id"]) for t in await tabela(con, LEDGER)]
    assert atores == [("system", SEM_LOGIN)] * 2


# planos da equipe

FORA = "Você não participa mais desta equipe. O texto não foi gravado."


# A cópia que a passagem vai deixar na conta da equipe: o mesmo plano, com o mesmo id.
async def copiar_para_a_equipe(pool: Pool, chaves: Chaves, equipe_id: UUID, plano: Plano) -> None:
    conta = await abrir_conta_da_equipe(pool, chaves, equipe_id, ANA)
    async with com_conta(pool, conta.account_hash) as tx:
        await gravar_plano(tx, conta, chaves, plano, 201)


async def linhas_da(con: Con, conta: Conta) -> dict[str, list[Any]]:
    tabelas = (ENTIDADES, VERSOES, LEDGER, "idempotency.keys", "audit.agent_action_log")
    return {t: [x for x in await tabela(con, t) if x["account_hash"] == conta.account_hash] for t in tabelas}


async def test_colegas_listam_abrem_e_gravam_os_mesmos_planos(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    so_da_ana = await de_ana.criar("Só da Ana")
    await formar_equipe(con, pool, chaves, ANA.usuario_id, BIA.usuario_id)
    plano = await de_ana.criar("Da equipe")
    salvo = await de_bia.salvar_secao(plano.id, "capa", {"empresa": "Maré Clara"})
    assert await de_ana.obter(plano.id) == await de_bia.obter(plano.id) == salvo
    assert await ids(de_ana) == await ids(de_bia) == [plano.id]
    atores = [t["actor_id"] for t in await tabela(con, LEDGER)]
    assert atores == [ANA.sessao_hash, ANA.sessao_hash, BIA.sessao_hash]
    # Quem sai volta à própria conta no pedido seguinte.
    await sair_da_equipe(con, ANA.usuario_id)
    assert await ids(de_ana) == [so_da_ana.id]
    assert await de_ana.obter(plano.id) is None


async def test_entrada_durante_o_pedido_grava_na_equipe(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    pessoal = await abrir_conta(pool, chaves, ANA)
    criado = await mudar_durante(
        con,
        ANA.usuario_id,
        de_ana.criar("Padaria", CHAVE),
        lambda: formar_equipe(con, pool, chaves, ANA.usuario_id, BIA.usuario_id),
    )
    assert await de_bia.obter(criado.id) == criado
    # A primeira tentativa não deixa nada na conta pessoal, nem a chave.
    assert await linhas_da(con, pessoal) == {t: [] for t in await linhas_da(con, pessoal)}
    da_equipe = await linhas_da(con, await abrir_conta(pool, chaves, ANA))
    assert [len(da_equipe[t]) for t in (ENTIDADES, VERSOES, LEDGER, "idempotency.keys")] == [1, 1, 1, 1]
    assert await de_ana.criar("Padaria", CHAVE) == criado


async def test_entrada_durante_a_gravacao_de_uma_secao_grava_na_copia_da_equipe(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    plano = await de_ana.criar("Padaria")
    pessoal = await abrir_conta(pool, chaves, ANA)
    antes = await linhas_da(con, pessoal)

    async def entrar() -> None:
        equipe_id = await formar_equipe(con, pool, chaves, ANA.usuario_id, BIA.usuario_id)
        await copiar_para_a_equipe(pool, chaves, equipe_id, plano)

    salvo = await mudar_durante(
        con, ANA.usuario_id, de_ana.salvar_secao(plano.id, "capa", {"empresa": "Sol"}, CHAVE), entrar
    )
    assert salvo.capa.empresa == "Sol"
    assert await de_bia.obter(plano.id) == salvo
    assert await linhas_da(con, pessoal) == antes


@pytest.mark.parametrize("destino", ["nenhuma equipe", "outra equipe"])
async def test_saida_durante_o_pedido_recusa_e_nao_grava_na_conta_pessoal(
    destino: str, de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    plano = await de_ana.criar("Padaria")
    equipe_id = await formar_equipe(con, pool, chaves, ANA.usuario_id, BIA.usuario_id)
    # O mesmo id nas duas contas: sem a conferência, o texto da equipe cairia no plano pessoal.
    await copiar_para_a_equipe(pool, chaves, equipe_id, plano)
    pessoal, da_equipe = await abrir_conta_pessoal(pool, chaves, ANA), await abrir_conta(pool, chaves, ANA)
    antes = [await linhas_da(con, pessoal), await linhas_da(con, da_equipe)]

    async def mudar() -> None:
        await sair_da_equipe(con, ANA.usuario_id)
        if destino == "outra equipe":
            await formar_equipe(con, pool, chaves, ANA.usuario_id)

    with pytest.raises(Conflito, match=FORA) as erro:
        await mudar_durante(
            con, ANA.usuario_id, de_ana.salvar_secao(plano.id, "capa", {"empresa": "Texto da equipe"}, CHAVE), mudar
        )
    assert erro.value.motivo == "fora_da_equipe"
    assert [await linhas_da(con, pessoal), await linhas_da(con, da_equipe)] == antes
    assert await de_bia.obter(plano.id) == plano


async def test_a_gravacao_espera_a_trava_exclusiva_de_outra_conexao(de_ana: RepositorioPlanos, con: Con) -> None:
    async def conferir() -> None:
        assert await tabela(con, LEDGER) == []

    criado = await mudar_durante(con, ANA.usuario_id, de_ana.criar("Padaria"), conferir)
    assert await ids(de_ana) == [criado.id]


async def test_quem_entrou_e_repete_o_pedido_com_a_mesma_chave_nao_conflita_nem_mistura_as_contas(
    de_ana: RepositorioPlanos, de_bia: RepositorioPlanos, pool: Pool, chaves: Chaves, con: Con
) -> None:
    # Gravados na conta pessoal, com as respostas perdidas.
    plano = await de_ana.criar("Padaria", CHAVE)
    salvo = await de_ana.salvar_secao(plano.id, "capa", {"empresa": "Sol"}, CHAVE2)
    pessoal = await abrir_conta(pool, chaves, ANA)
    antes = await linhas_da(con, pessoal)
    equipe_id = await formar_equipe(con, pool, chaves, ANA.usuario_id, BIA.usuario_id)
    await copiar_para_a_equipe(pool, chaves, equipe_id, salvo)

    colega = await de_bia.salvar_secao(plano.id, "capa", {"empresa": "Lua"})
    na_equipe = await linhas_da(con, await abrir_conta(pool, chaves, ANA))

    # Nem um segundo plano, nem a edição da colega desfeita.
    assert await de_ana.criar("Padaria", CHAVE) == plano
    assert await de_ana.salvar_secao(plano.id, "capa", {"empresa": "Sol"}, CHAVE2) == salvo
    assert await de_ana.obter(plano.id) == colega
    assert await linhas_da(con, await abrir_conta(pool, chaves, ANA)) == na_equipe
    depois = await linhas_da(con, pessoal)
    auditoria = "audit.agent_action_log"
    assert [a["outcome"] for a in depois.pop(auditoria)[len(antes.pop(auditoria)) :]] == ["replayed"] * 2
    assert depois == antes

    # Com outro conteúdo é outro pedido: a chave da conta pessoal não o impede.
    assert (await de_ana.salvar_secao(plano.id, "capa", {"empresa": "Mar"}, CHAVE2)).capa.empresa == "Mar"

    # Fora da equipe, cada chave continua com o que ela fez na conta pessoal.
    await sair_da_equipe(con, ANA.usuario_id)
    assert await de_ana.criar("Padaria", CHAVE) == plano
    assert await de_ana.salvar_secao(plano.id, "capa", {"empresa": "Sol"}, CHAVE2) == salvo
    assert await ids(de_ana) == [plano.id]


async def test_se_a_conta_nao_para_de_mudar_a_gravacao_desiste_na_terceira_e_pode_ser_repetida(
    pool: Pool, chaves: Chaves
) -> None:
    aberturas = 0

    async def abrir() -> Conta:
        nonlocal aberturas
        aberturas += 1
        return await abrir_conta(pool, chaves, ANA)

    async def gravar(_: Conta) -> None:
        raise ContaMudou(entrou=True)

    with pytest.raises(IdempotenciaError, match="Tente novamente em instantes") as erro:
        await na_conta_atual(abrir, gravar)
    assert (aberturas, erro.value.status, erro.value.esperar_s) == (3, 409, 1)


# O que o repositório em TypeScript, já removido, gravou.


async def test_abre_reconhece_e_regrava_o_que_o_typescript_gravou(pool: Pool, con: Con) -> None:
    gravacao: Any = json.loads((Path(__file__).parent / "vetores" / "gravacao.json").read_text(encoding="utf-8"))
    chaves = derivar_chaves(bytes.fromhex(gravacao["mestra"]))
    await con.execute("update security.chave_mestra set impressao = $1", impressao_da_chave(chaves))
    for nome, linhas in gravacao["tabelas"].items():
        comando = f"insert into {nome} select * from jsonb_populate_recordset(null::{nome}, $1)"
        await con.execute(comando, json.dumps(linhas))
    acesso = Acesso(UUID(gravacao["acesso"]["usuarioId"]), gravacao["acesso"]["sessaoHash"])
    repo = RepositorioPlanos(pool, chaves, acesso)
    criado, secoes = gravacao["criado"], gravacao["secoes"]
    plano_id, ultimo = criado["resposta"]["id"], secoes[-1]["resposta"]

    # Abre.
    assert serializar(await obter(repo, plano_id)) == ultimo
    assert await repo.listar() == [
        {"id": plano_id, "nome": "Sensora \ud800  ﬁrme", "atualizadoEm": ultimo["atualizadoEm"]}
    ]

    # Reconhece cada reenvio: um hash diferente do calculado pelo TypeScript daria 409.
    assert serializar(await repo.criar(criado["nome"], criado["chave"])) == criado["resposta"]
    for s in secoes:
        assert serializar(await repo.salvar_secao(plano_id, s["secao"], s["dados"], s["chave"])) == s["resposta"]
    assert len(await tabela(con, LEDGER)) == 4

    # Regrava: o mesmo conteúdo precisa dar a impressão que o TypeScript calculou.
    salvo = await repo.salvar_secao(plano_id, secoes[-1]["secao"], secoes[-1]["dados"])
    assert serializar(salvo) == {**ultimo, "atualizadoEm": salvo.atualizadoEm}
    assert salvo.atualizadoEm > ultimo["atualizadoEm"]
    versoes = await tabela(con, VERSOES)
    assert [v["version"] for v in versoes] == [1, 2, 3, 4, 5]
    assert versoes[4]["canonical_fingerprint"] == versoes[3]["canonical_fingerprint"]
    assert await repo.obter(plano_id) == salvo
