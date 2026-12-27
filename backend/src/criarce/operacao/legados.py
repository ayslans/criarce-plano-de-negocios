"""Conversão dos planos das tabelas antigas, que só são lidas, para a conta do dono de cada um."""

from criarce.banco import Conexao, Pool, conexao
from criarce.operacao.copiar import Resultado, Situacao, copiar, copiar_cada, na_conta_do_sistema
from criarce.planos.schema import Plano, iso, ler_json
from criarce.seguranca.chaves import Chaves
from criarce.seguranca.conta import conferir_chave_mestra


# Sem filtro de dono: só a migração usa, nunca uma rota.
async def ler_plano_legado(con: Conexao, plano_id: str) -> Plano | None:
    plano = await con.fetchrow("select id, nome, criado_em, atualizado_em from planos where id = $1", plano_id)
    if not plano:
        return None
    secoes = await con.fetch("select secao, dados from plano_secoes where plano_id = $1", plano_id)
    avaliacoes = await con.fetch("select bloco, nota from plano_avaliacoes where plano_id = $1", plano_id)
    return Plano.model_validate(
        {
            "id": plano["id"],
            "nome": plano["nome"],
            "criadoEm": iso(plano["criado_em"]),
            "atualizadoEm": iso(plano["atualizado_em"]),
            **{secao: ler_json(dados.encode()) for secao, dados in secoes},
            "avaliacoes": {bloco: nota for bloco, nota in avaliacoes},
        }
    )


async def migrar_legados(pool: Pool, chaves: Chaves) -> Resultado:
    await conferir_chave_mestra(pool, chaves)
    async with conexao(pool) as con:
        donos = {linha["id"]: linha["usuario_id"] for linha in await con.fetch("select id, usuario_id from planos")}

    async def obter(plano_id: str) -> Plano | None:
        async with conexao(pool) as con:
            return await ler_plano_legado(con, plano_id)

    async def gravar(plano: Plano) -> Situacao | None:
        return await na_conta_do_sistema(
            pool, chaves, donos[plano.id], "migracao", lambda conta: copiar(pool, conta, chaves, plano, "migracao")
        )

    return await copiar_cada(sorted(donos), obter, gravar)
