"""`portfolio.test.ts` portado, e `GET /api/entrada`."""

import os
import re
from dataclasses import asdict, replace

import asyncpg
import httpx
import pytest
from conftest import ENV, RAIZ, Con

from criarce.app import criar_app
from criarce.banco import Pool
from criarce.config import ler_config
from criarce.portfolio import PORTFOLIO_PADRAO, listar_portfolio, semear_portfolio

FORA_DO_AR = "postgres://x:y@127.0.0.1:1/x?connect_timeout=1"


async def pedir_entrada(**env: str) -> httpx.Response:
    app = criar_app(ler_config({**ENV, "CHAVES_DIR": os.environ["CHAVES_DIR"], **env}))
    http = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://teste")
    async with app.router.lifespan_context(app), http:
        return await http.get("/api/entrada")


async def test_semeia_as_startups_padrao_e_as_lista_na_mesma_ordem(pool: Pool, con: Con) -> None:
    assert await semear_portfolio(con) == len(PORTFOLIO_PADRAO)
    assert await listar_portfolio(pool) == list(PORTFOLIO_PADRAO)


async def test_semear_de_novo_atualiza_textos_e_ordem_sem_duplicar(pool: Pool, con: Con) -> None:
    await semear_portfolio(con)
    primeira, segunda = PORTFOLIO_PADRAO[:2]
    nova = replace(primeira, descricao="Nova descrição.")
    await semear_portfolio(con, [segunda, nova])
    startups = await listar_portfolio(pool)
    assert len(startups) == len(PORTFOLIO_PADRAO)
    assert startups[:2] == [segunda, nova]


async def test_recusa_arquivo_que_nao_seja_um_nome_webp_simples(pool: Pool, con: Con) -> None:
    for arquivo in ("../segredo.webp", "foto.png", "Pasta/foto.webp"):
        with pytest.raises(asyncpg.CheckViolationError):
            await semear_portfolio(con, [replace(PORTFOLIO_PADRAO[0], arquivo=arquivo)])
    assert await listar_portfolio(pool) == []


# A demonstração estática usa a lista do TypeScript.
def test_a_lista_padrao_e_a_do_typescript() -> None:
    fonte = (RAIZ / "src/features/entrada/startups-portfolio.ts").read_text(encoding="utf-8")
    campos = re.findall(r'\{ nome: "(.*?)", segmento: "(.*?)", descricao: "(.*?)", arquivo: "(.*?)" \}', fonte)
    assert campos == [tuple(asdict(s).values()) for s in PORTFOLIO_PADRAO]


@pytest.mark.parametrize(
    ("env", "com_email"),
    [({}, True), ({"RESEND_API_KEY": ""}, False), ({"AUTH_DESATIVADA": "1"}, False)],
    ids=["com Resend", "sem Resend", "login desativado"],
)
async def test_entrada_e_publica_e_diz_se_ha_login_por_email(
    env: dict[str, str], com_email: bool, url_app: str, con: Con
) -> None:
    startup = replace(PORTFOLIO_PADRAO[0], nome="Só esta")
    await semear_portfolio(con, [startup])
    r = await pedir_entrada(DATABASE_URL=url_app, **env)
    assert (r.status_code, r.json()) == (200, {"comEmail": com_email, "startups": [asdict(startup)]})


async def test_entrada_com_a_tabela_vazia_devolve_a_lista_padrao(url_app: str) -> None:
    r = await pedir_entrada(DATABASE_URL=url_app)
    assert r.json()["startups"] == [asdict(s) for s in PORTFOLIO_PADRAO]


async def test_entrada_com_o_banco_fora_do_ar_responde_503() -> None:
    r = await pedir_entrada(DATABASE_URL=FORA_DO_AR)
    assert (r.status_code, r.json()) == (503, {"erro": "Banco de dados indisponível. Tente novamente em instantes."})
